import prisma from '../db.js';
import { logHrActivity } from '../services/hrActivity.js';

const HH_API = 'https://api.hh.ru';
const PAGE_SIZE = 50;
const MAX_PAGES = 40;
const userAgent = () => {
    const value = process.env.HH_USER_AGENT?.trim();
    if (!value) {
        throw new Error('В server/.env задайте HH_USER_AGENT с названием приложения и реальным контактным email');
    }
    return value;
};

async function publicGet(url) {
    const target = new URL(url, HH_API);
    if (target.origin !== HH_API) throw new Error('Недопустимый URL HeadHunter API');
    const response = await fetch(target, {
        headers: {
            Accept: 'application/json',
            'User-Agent': userAgent(),
            'HH-User-Agent': userAgent(),
        },
        signal: AbortSignal.timeout(20000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        if (body?.errors?.some((error) => error.type === 'bad_user_agent')) {
            throw new Error('HH отклонил User-Agent. Укажите в server/.env название приложения и настоящий контактный email в HH_USER_AGENT, затем перезапустите сервер.');
        }
        const detail = body?.errors?.[0]?.value || body?.description || `HTTP ${response.status}`;
        throw new Error(response.status === 429
            ? 'HeadHunter временно ограничил частоту запросов. Попробуйте позже.'
            : `HeadHunter API: ${detail}`);
    }
    if (!body) {
        throw new Error('HeadHunter вернул не JSON. Возможно, требуется пройти CAPTCHA.');
    }
    return body;
}

async function getPages(url) {
    const first = new URL(url, HH_API);
    first.searchParams.set('page', '0');
    first.searchParams.set('per_page', String(PAGE_SIZE));
    const items = [];
    let pages = 1;
    for (let page = 0; page < Math.min(pages, MAX_PAGES); page += 1) {
        const pageUrl = new URL(first);
        pageUrl.searchParams.set('page', String(page));
        const response = await publicGet(pageUrl.toString());
        items.push(...(response.items || []));
        pages = Number(response.pages || 1);
        if (page + 1 >= pages || page + 1 >= MAX_PAGES) break;
    }
    return items;
}

export const searchPublicEmployers = async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search.length < 2) {
        return res.status(400).json({ status: 'error', message: 'Введите не менее двух символов для поиска компании' });
    }
    try {
        const params = new URLSearchParams({
            text: search.slice(0, 100),
            only_with_vacancies: 'true',
            sort_by: 'by_vacancies_open',
            per_page: '20',
            page: '0',
        });
        const result = await publicGet(`${HH_API}/employers?${params}`);
        res.json({
            status: 'success',
            employers: (result.items || []).map((employer) => ({
                id: String(employer.id),
                name: employer.name,
                url: employer.alternate_url || null,
                logo: employer.logo_urls?.original || employer.logo_urls?.['90'] || null,
                openVacancies: employer.open_vacancies || 0,
                description: employer.description || null,
            })),
        });
    } catch (error) {
        console.error('Public HH employer search error:', error);
        res.status(502).json({ status: 'error', message: error.message || 'Не удалось найти компании в HeadHunter' });
    }
};

export const selectPublicEmployer = async (req, res) => {
    const { employerId } = req.body;
    if (typeof employerId !== 'string' || !/^\d+$/.test(employerId)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный ID работодателя' });
    }
    try {
        const employer = await publicGet(`${HH_API}/employers/${encodeURIComponent(employerId)}`);
        const selection = await prisma.headHunterPublicSelection.upsert({
            where: { userId: req.user.userId },
            create: {
                userId: req.user.userId,
                employerId: String(employer.id),
                employerName: employer.name,
                employerUrl: employer.alternate_url || null,
            },
            update: {
                employerId: String(employer.id),
                employerName: employer.name,
                employerUrl: employer.alternate_url || null,
                lastSyncedAt: null,
            },
        });
        await logHrActivity(req.user.userId, 'HEADHUNTER_PUBLIC', String(employer.id), 'COMPANY_SELECTED', `Выбран публичный профиль работодателя ${employer.name}`);
        res.json({ status: 'success', selection });
    } catch (error) {
        console.error('Select public HH employer error:', error);
        res.status(502).json({ status: 'error', message: error.message || 'Не удалось выбрать компанию HeadHunter' });
    }
};

export const getPublicHeadHunterStatus = async (req, res) => {
    try {
        const selection = await prisma.headHunterPublicSelection.findUnique({ where: { userId: req.user.userId } });
        const where = selection
            ? { source: 'HEADHUNTER', hhEmployerId: selection.employerId, archivedAt: null }
            : { source: 'HEADHUNTER', createdById: req.user.userId, archivedAt: null };
        const [vacancies, recentVacancies] = await Promise.all([
            prisma.vacancy.count({ where }),
            prisma.vacancy.findMany({
                where,
                include: { _count: { select: { candidates: { where: { archivedAt: null } } } } },
                orderBy: { hhSyncedAt: 'desc' },
                take: 8,
            }),
        ]);

        res.json({
            status: 'success',
            mode: 'public',
            userAgentConfigured: Boolean(process.env.HH_USER_AGENT?.trim()),
            connected: Boolean(selection),
            company: selection,
            imported: {
                vacancies,
                candidates: 0,
                applications: 0,
                recentVacancies,
                recentCandidates: [],
            },
        });
    } catch (error) {
        console.error('Public HH status error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить публичный источник HH' });
    }
};

export const getPublicVacancies = async (req, res) => {
    try {
        const employerId = typeof req.query.employerId === 'string' ? req.query.employerId : null;
        const selection = employerId
            ? { employerId }
            : await prisma.headHunterPublicSelection.findUnique({ where: { userId: req.user.userId } });
        if (!selection?.employerId) {
            return res.status(409).json({ status: 'error', message: 'Сначала выберите компанию HeadHunter' });
        }
        const vacancies = await getPages(`${HH_API}/vacancies?${new URLSearchParams({
            employer_id: selection.employerId,
            per_page: String(PAGE_SIZE),
            page: '0',
        })}`);
        res.json({
            status: 'success',
            vacancies: vacancies.map((vacancy) => ({
                id: String(vacancy.id),
                title: vacancy.name,
                employer: vacancy.employer?.name || selection.employerName || 'HeadHunter',
                url: vacancy.alternate_url || null,
                area: vacancy.area?.name || null,
                publishedAt: vacancy.published_at || null,
                employment: vacancy.employment?.name || null,
                salary: vacancy.salary || null,
                snippet: vacancy.snippet || null,
            })),
        });
    } catch (error) {
        console.error('Public HH vacancy search error:', error);
        res.status(502).json({ status: 'error', message: error.message || 'Не удалось получить публичные вакансии' });
    }
};

export const syncPublicHeadHunter = async (req, res) => {
    const selection = await prisma.headHunterPublicSelection.findUnique({ where: { userId: req.user.userId } });
    if (!selection) {
        return res.status(409).json({ status: 'error', message: 'Сначала найдите и выберите компанию HeadHunter' });
    }
    try {
        const hhVacancies = await getPages(`${HH_API}/vacancies?${new URLSearchParams({
            employer_id: selection.employerId,
            per_page: String(PAGE_SIZE),
            page: '0',
        })}`);
        const importedIds = [];
        for (const item of hhVacancies) {
            if (!item.id) continue;
            const hhVacancyId = String(item.id);
            const title = item.name || `Вакансия ${hhVacancyId}`;
            const department = item.professional_roles?.map((role) => role.name).filter(Boolean).join(', ')
                || item.department?.name
                || 'Не указан';
            const description = [item.snippet?.responsibility, item.snippet?.requirement].filter(Boolean).join('\n\n') || null;
            const vacancy = await prisma.vacancy.upsert({
                where: { hhVacancyId },
                create: {
                    title,
                    department,
                    location: item.area?.name || null,
                    employmentType: item.employment?.name || 'Не указан',
                    description,
                    status: 'OPEN',
                    createdById: req.user.userId,
                    source: 'HEADHUNTER',
                    hhEmployerId: selection.employerId,
                    hhVacancyId,
                    hhUrl: item.alternate_url || null,
                    hhUpdatedAt: item.published_at ? new Date(item.published_at) : null,
                    hhSyncedAt: new Date(),
                },
                update: {
                    title,
                    department,
                    location: item.area?.name || null,
                    employmentType: item.employment?.name || 'Не указан',
                    description,
                    status: 'OPEN',
                    hhEmployerId: selection.employerId,
                    hhUrl: item.alternate_url || null,
                    hhUpdatedAt: item.published_at ? new Date(item.published_at) : null,
                    hhSyncedAt: new Date(),
                },
            });
            importedIds.push(hhVacancyId);
        }

        await prisma.vacancy.updateMany({
            where: {
                source: 'HEADHUNTER',
                hhEmployerId: selection.employerId,
                status: 'OPEN',
                ...(importedIds.length ? { hhVacancyId: { notIn: importedIds } } : {}),
            },
            data: { status: 'PAUSED', hhSyncedAt: new Date() },
        });
        await prisma.headHunterPublicSelection.update({
            where: { userId: req.user.userId },
            data: { lastSyncedAt: new Date() },
        });
        await logHrActivity(req.user.userId, 'HEADHUNTER_PUBLIC', selection.employerId, 'PUBLIC_VACANCIES_SYNCED', `Загружено публичных вакансий: ${importedIds.length}`);
        res.json({
            status: 'success',
            summary: {
                company: selection.employerName,
                vacancies: importedIds.length,
                candidates: 0,
                notice: 'Публичный API не предоставляет отклики кандидатов. Для них требуется авторизация работодателя.',
            },
        });
    } catch (error) {
        console.error('Public HH sync error:', error);
        res.status(502).json({ status: 'error', message: error.message || 'Не удалось синхронизировать публичные вакансии' });
    }
};

export const clearPublicEmployer = async (req, res) => {
    try {
        await prisma.headHunterPublicSelection.deleteMany({ where: { userId: req.user.userId } });
        res.json({ status: 'success', message: 'Выбранная компания отключена. Импортированные вакансии сохранены.' });
    } catch (error) {
        console.error('Clear public HH company error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось сбросить выбранную компанию' });
    }
};
