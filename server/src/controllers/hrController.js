import prisma from '../db.js';
import {
    logHrActivity,
    notifyHrAdmins,
    notifyHrUser,
} from '../services/hrActivity.js';
import { canRecruit, isHrManager } from '../utils/hrPermissions.js';

const candidateStages = ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'];
const vacancyStatuses = ['OPEN', 'PAUSED', 'CLOSED'];
const interviewTypes = ['SCREENING', 'TECHNICAL', 'FINAL'];
const interviewStatuses = ['PLANNED', 'COMPLETED', 'CANCELLED'];
const timeOffTypes = ['VACATION', 'SICK', 'PERSONAL'];
const timeOffStatuses = ['PENDING', 'APPROVED', 'REJECTED'];

export const getHrDashboard = async (req, res) => {
    try {
        const isManager = isHrManager(req.user.role);
        const hasRecruitmentAccess = canRecruit(req.user.role);
        const ownTasks = { assignedToId: req.user.userId };
        const since = new Date();
        const until = new Date(since.getTime() + 14 * 86400000);
        const [employeeCount, activeCandidates, openVacancies, upcomingInterviews, pendingTimeOff, approvedTimeOff, ownRequests] = await Promise.all([
            prisma.user.count({ where: { role: { not: 'ADMIN' } } }),
            hasRecruitmentAccess
                ? prisma.candidate.count({ where: { archivedAt: null, stage: { notIn: ['HIRED', 'REJECTED'] } } })
                : Promise.resolve(0),
            hasRecruitmentAccess
                ? prisma.vacancy.count({ where: { archivedAt: null, status: 'OPEN' } })
                : Promise.resolve(0),
            hasRecruitmentAccess
                ? prisma.interview.count({ where: { status: 'PLANNED', scheduledAt: { gte: since, lte: until } } })
                : Promise.resolve(0),
            prisma.timeOffRequest.count({
                where: isManager
                    ? { status: 'PENDING' }
                    : req.user.role === 'DEPARTMENT_MANAGER'
                        ? { status: 'PENDING', user: { department: req.user.department || '__no_department__' } }
                        : { userId: req.user.userId, status: 'PENDING' },
            }),
            prisma.timeOffRequest.count({
                where: { userId: req.user.userId, status: 'APPROVED', endDate: { gte: since } },
            }),
            isManager
                ? Promise.resolve([])
                : req.user.role === 'DEPARTMENT_MANAGER'
                    ? prisma.timeOffRequest.findMany({
                        where: { user: { department: req.user.department || '__no_department__' } },
                        select: { id: true },
                    })
                : prisma.timeOffRequest.findMany({
                    where: { userId: req.user.userId },
                    select: { id: true },
                }),
        ]);
        const activities = await prisma.hrActivity.findMany({
            where: isManager
                ? {}
                : hasRecruitmentAccess
                    ? { entityType: { in: ['CANDIDATE', 'CANDIDATE_ACCESS', 'VACANCY', 'INTERVIEW', 'HEADHUNTER'] } }
                    : { entityType: 'TIME_OFF', entityId: { in: ownRequests.map((request) => request.id) } },
            include: { actor: { select: { name: true, position: true } } },
            orderBy: { createdAt: 'desc' },
            take: 8,
        });
        res.json({
            status: 'success',
            dashboard: {
                employeeCount: isManager ? employeeCount : 1,
                activeCandidates,
                openVacancies,
                upcomingInterviews,
                pendingTimeOff,
                approvedTimeOff,
                activities,
                ...(!hasRecruitmentAccess ? { personalTaskCount: await prisma.task.count({ where: ownTasks }) } : {}),
            },
        });
    } catch (error) {
        console.error('HR dashboard error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить HR-обзор' });
    }
};

export const getHrReports = async (req, res) => {
    try {
        const hasRecruitmentAccess = canRecruit(req.user.role);
        const isManager = isHrManager(req.user.role);
        const [candidateGroups, vacancyGroups, timeOffGroups, onboardingGroups, interviewCount, employees] = await Promise.all([
            hasRecruitmentAccess
                ? prisma.candidate.groupBy({ by: ['stage'], where: { archivedAt: null }, _count: { _all: true } })
                : Promise.resolve([]),
            hasRecruitmentAccess
                ? prisma.vacancy.groupBy({ by: ['status'], where: { archivedAt: null }, _count: { _all: true } })
                : Promise.resolve([]),
            prisma.timeOffRequest.groupBy({
                by: ['status'],
                where: isManager
                    ? {}
                    : req.user.role === 'DEPARTMENT_MANAGER'
                        ? { user: { department: req.user.department || '__no_department__' } }
                        : { userId: req.user.userId },
                _count: { _all: true },
            }),
            prisma.onboardingItem.groupBy({
                by: ['status'],
                where: isManager
                    ? {}
                    : req.user.role === 'DEPARTMENT_MANAGER'
                        ? { employee: { department: req.user.department || '__no_department__' } }
                        : { employeeId: req.user.userId },
                _count: { _all: true },
            }),
            prisma.interview.count({
                where: hasRecruitmentAccess ? {} : { interviewerId: req.user.userId },
            }),
            prisma.user.findMany({
                where: isManager
                    ? { role: { not: 'ADMIN' } }
                    : req.user.role === 'DEPARTMENT_MANAGER'
                        ? { role: { not: 'ADMIN' }, department: req.user.department || '__no_department__' }
                        : { id: req.user.userId },
                select: { id: true, name: true, position: true, department: true, startDate: true },
                orderBy: { name: 'asc' },
            }),
        ]);
        res.json({
            status: 'success',
            report: {
                candidates: Object.fromEntries(candidateGroups.map((item) => [item.stage, item._count._all])),
                vacancies: Object.fromEntries(vacancyGroups.map((item) => [item.status, item._count._all])),
                timeOff: Object.fromEntries(timeOffGroups.map((item) => [item.status, item._count._all])),
                onboarding: Object.fromEntries(onboardingGroups.map((item) => [item.status, item._count._all])),
                interviewCount,
                employees,
            },
        });
    } catch (error) {
        console.error('HR reports error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось сформировать HR-отчёт' });
    }
};

export const getCandidates = async (req, res) => {
    try {
        const where = {};
        where.archivedAt = null;
        if (req.query.stage) {
            if (!candidateStages.includes(req.query.stage)) {
                return res.status(400).json({ status: 'error', message: 'Некорректный этап кандидата' });
            }
            where.stage = req.query.stage;
        }
        if (req.query.search?.trim()) {
            const search = req.query.search.trim().slice(0, 100);
            where.OR = [
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { position: { contains: search, mode: 'insensitive' } },
            ];
        }
        const candidates = await prisma.candidate.findMany({
            where,
            include: {
                vacancy: { select: { id: true, title: true, department: true } },
                owner: { select: { id: true, name: true } },
                _count: { select: { interviews: true } },
                applications: {
                    include: { vacancy: { select: { id: true, title: true } } },
                    orderBy: { updatedAt: 'desc' },
                },
            },
            orderBy: { updatedAt: 'desc' },
        });
        await logHrActivity(req.user.userId, 'CANDIDATE_ACCESS', 'LIST', 'VIEWED', `Открыт список кандидатов (${candidates.length} записей)`);
        res.json({ status: 'success', candidates });
    } catch (error) {
        console.error('Get candidates error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить кандидатов' });
    }
};

export const getCandidateHistory = async (req, res) => {
    try {
        const candidate = await prisma.candidate.findUnique({
            where: { id: req.params.id },
            select: { id: true },
        });
        if (!candidate) return res.status(404).json({ status: 'error', message: 'Кандидат не найден' });
        const history = await prisma.hrActivity.findMany({
            where: { entityType: 'CANDIDATE', entityId: req.params.id },
            include: { actor: { select: { id: true, name: true, role: true, position: true } } },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });
        res.json({ status: 'success', history });
    } catch (error) {
        console.error('Get candidate history error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить историю кандидата' });
    }
};

export const createCandidate = async (req, res) => {
    const { firstName, lastName, email, phone, position, source, notes, vacancyId } = req.body;
    if (![firstName, lastName, position].every((value) => typeof value === 'string' && value.trim())) {
        return res.status(400).json({ status: 'error', message: 'Имя, фамилия и должность кандидата обязательны' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный email кандидата' });
    }
    try {
        const candidate = await prisma.candidate.create({
            data: {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                email: email?.trim() || null,
                phone: phone?.trim() || null,
                position: position.trim(),
                source: source?.trim() || null,
                notes: notes?.trim() || null,
                vacancyId: vacancyId || null,
                ownerId: req.user.userId,
            },
            include: { vacancy: true, owner: { select: { id: true, name: true } } },
        });
        await logHrActivity(req.user.userId, 'CANDIDATE', candidate.id, 'CREATED', `Добавлен кандидат ${candidate.firstName} ${candidate.lastName}`);
        res.status(201).json({ status: 'success', candidate });
    } catch (error) {
        console.error('Create candidate error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось добавить кандидата' });
    }
};

export const updateCandidate = async (req, res) => {
    const { id } = req.params;
    const { firstName, lastName, email, phone, position, source, notes, vacancyId, stage } = req.body;
    if (stage !== undefined && !candidateStages.includes(stage)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный этап кандидата' });
    }
    try {
        const existing = await prisma.candidate.findUnique({ where: { id } });
        if (!existing) return res.status(404).json({ status: 'error', message: 'Кандидат не найден' });
        const data = {};
        for (const [key, value] of Object.entries({ firstName, lastName, email, phone, position, source, notes, vacancyId, stage })) {
            if (value !== undefined) data[key] = value === '' ? null : value;
        }
        if (firstName !== undefined) data.firstName = firstName.trim();
        if (lastName !== undefined) data.lastName = lastName.trim();
        if (position !== undefined) data.position = position.trim();
        if (email !== undefined && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ status: 'error', message: 'Некорректный email кандидата' });
        }
        if (stage === 'REJECTED' && existing.stage !== 'REJECTED') {
            const settings = await prisma.hrSettings.findUnique({ where: { id: 'default' } });
            data.retentionAt = new Date(Date.now() + (settings?.candidateRetentionDays || 365) * 86400000);
        } else if (stage && stage !== 'REJECTED' && existing.stage === 'REJECTED') {
            data.retentionAt = null;
        }
        const candidate = await prisma.candidate.update({
            where: { id },
            data,
            include: { vacancy: true, owner: { select: { id: true, name: true } } },
        });
        const stageChanged = stage !== undefined && stage !== existing.stage;
        const notesChanged = notes !== undefined && notes !== existing.notes;
        if (stageChanged) {
            await logHrActivity(req.user.userId, 'CANDIDATE', id, 'STAGE_CHANGED', `Этап кандидата: ${existing.stage} → ${stage}`);
        }
        if (notesChanged) {
            await logHrActivity(req.user.userId, 'CANDIDATE', id, 'NOTES_UPDATED', typeof notes === 'string' && notes.trim() ? 'Добавлена или обновлена заметка кандидата' : 'Заметка кандидата удалена');
        }
        if (!stageChanged && !notesChanged) {
            await logHrActivity(req.user.userId, 'CANDIDATE', id, 'UPDATED', `Обновлён профиль кандидата ${candidate.firstName} ${candidate.lastName}`);
        }
        res.json({ status: 'success', candidate });
    } catch (error) {
        console.error('Update candidate error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить кандидата' });
    }
};

export const deleteCandidate = async (req, res) => {
    try {
        const candidate = await prisma.candidate.findUnique({
            where: { id: req.params.id },
            include: { _count: { select: { applications: true } } },
        });
        if (!candidate) return res.status(404).json({ status: 'error', message: 'Кандидат не найден' });
        if (candidate.hhResumeId || candidate._count.applications > 0) {
            const settings = await prisma.hrSettings.findUnique({ where: { id: 'default' } });
            const archivedAt = new Date();
            await prisma.candidate.update({
                where: { id: candidate.id },
                data: {
                    archivedAt,
                    stage: 'REJECTED',
                    retentionAt: candidate.retentionAt
                        || new Date(archivedAt.getTime() + (settings?.candidateRetentionDays || 365) * 86400000),
                },
            });
            await logHrActivity(req.user.userId, 'CANDIDATE', candidate.id, 'ARCHIVED', `Кандидат ${candidate.firstName} ${candidate.lastName} скрыт из HR Flow`);
            return res.json({ status: 'success', archived: true });
        }
        await prisma.candidate.delete({ where: { id: req.params.id } });
        await logHrActivity(req.user.userId, 'CANDIDATE', req.params.id, 'DELETED', `Удалён кандидат ${candidate.firstName} ${candidate.lastName}`);
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete candidate error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить кандидата' });
    }
};

export const getVacancies = async (_req, res) => {
    try {
        const vacancies = await prisma.vacancy.findMany({
            where: { archivedAt: null },
            include: {
                createdBy: { select: { id: true, name: true } },
                _count: {
                    select: {
                        candidates: { where: { archivedAt: null } },
                        hhApplications: { where: { source: 'HEADHUNTER', candidate: { archivedAt: null } } },
                    },
                },
            },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        });
        res.json({ status: 'success', vacancies });
    } catch (error) {
        console.error('Get vacancies error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить вакансии' });
    }
};

export const createVacancy = async (req, res) => {
    const { title, department, location, employmentType, description } = req.body;
    if (typeof title !== 'string' || !title.trim() || typeof department !== 'string' || !department.trim()) {
        return res.status(400).json({ status: 'error', message: 'Название вакансии и отдел обязательны' });
    }
    try {
        const vacancy = await prisma.vacancy.create({
            data: {
                title: title.trim(),
                department: department.trim(),
                location: location?.trim() || null,
                employmentType: employmentType?.trim() || 'Полная занятость',
                description: description?.trim() || null,
                createdById: req.user.userId,
            },
        });
        await logHrActivity(req.user.userId, 'VACANCY', vacancy.id, 'CREATED', `Открыта вакансия «${vacancy.title}»`);
        res.status(201).json({ status: 'success', vacancy });
    } catch (error) {
        console.error('Create vacancy error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось создать вакансию' });
    }
};

export const updateVacancy = async (req, res) => {
    const { title, department, location, employmentType, description, status } = req.body;
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
        return res.status(400).json({ status: 'error', message: 'Название вакансии не может быть пустым' });
    }
    if (department !== undefined && (typeof department !== 'string' || !department.trim())) {
        return res.status(400).json({ status: 'error', message: 'Укажите отдел вакансии' });
    }
    if (status !== undefined && !vacancyStatuses.includes(status)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный статус вакансии' });
    }
    try {
        const existing = await prisma.vacancy.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ status: 'error', message: 'Вакансия не найдена' });
        const data = {};
        for (const [key, value] of Object.entries({ title, department, location, employmentType, description, status })) {
            if (value !== undefined) data[key] = value === '' ? null : value;
        }
        const vacancy = await prisma.vacancy.update({
            where: { id: req.params.id },
            data: {
                ...data,
                ...(title !== undefined && { title: title.trim() }),
                ...(department !== undefined && { department: department.trim() }),
            },
        });
        if (status && status !== existing.status) {
            await logHrActivity(req.user.userId, 'VACANCY', vacancy.id, 'STATUS_CHANGED', `Статус вакансии «${vacancy.title}»: ${existing.status} → ${status}`);
        }
        res.json({ status: 'success', vacancy });
    } catch (error) {
        console.error('Update vacancy error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить вакансию' });
    }
};

export const deleteVacancy = async (req, res) => {
    try {
        const vacancy = await prisma.vacancy.findUnique({ where: { id: req.params.id } });
        if (!vacancy) return res.status(404).json({ status: 'error', message: 'Вакансия не найдена' });
        if (vacancy.hhVacancyId) {
            await prisma.vacancy.update({ where: { id: vacancy.id }, data: { archivedAt: new Date() } });
            await logHrActivity(req.user.userId, 'VACANCY', vacancy.id, 'ARCHIVED', `Вакансия «${vacancy.title}» скрыта из HR Flow`);
            return res.json({ status: 'success', archived: true });
        }
        await prisma.vacancy.delete({ where: { id: req.params.id } });
        await logHrActivity(req.user.userId, 'VACANCY', vacancy.id, 'DELETED', `Удалена вакансия «${vacancy.title}»`);
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete vacancy error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить вакансию' });
    }
};

export const getInterviews = async (_req, res) => {
    try {
        const interviews = await prisma.interview.findMany({
            include: {
                candidate: { select: { id: true, firstName: true, lastName: true, position: true } },
                interviewer: { select: { id: true, name: true, position: true } },
            },
            orderBy: { scheduledAt: 'asc' },
        });
        res.json({ status: 'success', interviews });
    } catch (error) {
        console.error('Get interviews error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить собеседования' });
    }
};

export const createInterview = async (req, res) => {
    const { title, type, scheduledAt, candidateId, interviewerId } = req.body;
    if (typeof title !== 'string' || !title.trim() || !candidateId || !scheduledAt) {
        return res.status(400).json({ status: 'error', message: 'Заполните название, кандидата и время собеседования' });
    }
    if (type && !interviewTypes.includes(type)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный формат собеседования' });
    }
    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ status: 'error', message: 'Некорректная дата собеседования' });
    }
    try {
        const interview = await prisma.interview.create({
            data: {
                title: title.trim(),
                type: type || 'SCREENING',
                scheduledAt: date,
                candidateId,
                interviewerId: interviewerId || null,
            },
            include: {
                candidate: { select: { firstName: true, lastName: true } },
                interviewer: { select: { id: true, name: true } },
            },
        });
        await logHrActivity(req.user.userId, 'INTERVIEW', interview.id, 'SCHEDULED', `Назначено собеседование: ${interview.candidate.firstName} ${interview.candidate.lastName}`);
        await logHrActivity(req.user.userId, 'CANDIDATE', candidateId, 'INTERVIEW_SCHEDULED', `Назначено собеседование «${interview.title}»`);
        if (interviewerId && interviewerId !== req.user.userId) {
            await notifyHrUser(interviewerId, 'INTERVIEW', `Вам назначено собеседование с ${interview.candidate.firstName} ${interview.candidate.lastName}`, 'INTERVIEW', interview.id);
        }
        res.status(201).json({ status: 'success', interview });
    } catch (error) {
        console.error('Create interview error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось назначить собеседование' });
    }
};

export const updateInterview = async (req, res) => {
    const { title, type, status, feedback, scheduledAt, candidateId, interviewerId } = req.body;
    if (status !== undefined && !interviewStatuses.includes(status)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный статус собеседования' });
    }
    if (type !== undefined && !interviewTypes.includes(type)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный тип собеседования' });
    }
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
        return res.status(400).json({ status: 'error', message: 'Название встречи обязательно' });
    }
    const parsedDate = scheduledAt === undefined ? undefined : new Date(scheduledAt);
    if (parsedDate && Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ status: 'error', message: 'Некорректная дата собеседования' });
    }
    try {
        const existing = await prisma.interview.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ status: 'error', message: 'Собеседование не найдено' });
        if (candidateId !== undefined) {
            const candidate = await prisma.candidate.findUnique({ where: { id: candidateId }, select: { id: true } });
            if (!candidate) return res.status(404).json({ status: 'error', message: 'Кандидат не найден' });
        }
        if (interviewerId) {
            const interviewer = await prisma.user.findUnique({ where: { id: interviewerId }, select: { id: true } });
            if (!interviewer) return res.status(404).json({ status: 'error', message: 'Интервьюер не найден' });
        }
        const interview = await prisma.interview.update({
            where: { id: req.params.id },
            data: {
                ...(title !== undefined && { title: title.trim() }),
                ...(type !== undefined && { type }),
                ...(status !== undefined && { status }),
                ...(feedback !== undefined && { feedback }),
                ...(scheduledAt !== undefined && { scheduledAt: parsedDate }),
                ...(candidateId !== undefined && { candidateId }),
                ...(interviewerId !== undefined && { interviewerId: interviewerId || null }),
            },
            include: { candidate: { select: { firstName: true, lastName: true } } },
        });
        await logHrActivity(req.user.userId, 'INTERVIEW', interview.id, 'UPDATED', `Обновлено собеседование «${interview.title}»`);
        await logHrActivity(req.user.userId, 'CANDIDATE', interview.candidateId, 'INTERVIEW_UPDATED', `Обновлено собеседование «${interview.title}»`);
        if (candidateId && candidateId !== existing.candidateId) {
            await logHrActivity(req.user.userId, 'CANDIDATE', existing.candidateId, 'INTERVIEW_MOVED', `Собеседование «${interview.title}» перенесено на другого кандидата`);
        }
        if (interviewerId && interviewerId !== existing.interviewerId) {
            await notifyHrUser(
                interviewerId,
                'INTERVIEW',
                `Вам назначено собеседование с ${interview.candidate.firstName} ${interview.candidate.lastName}`,
                'INTERVIEW',
                interview.id,
            );
        }
        res.json({ status: 'success', interview });
    } catch (error) {
        console.error('Update interview error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить собеседование' });
    }
};

export const deleteInterview = async (req, res) => {
    try {
        const interview = await prisma.interview.findUnique({
            where: { id: req.params.id },
            include: { candidate: { select: { firstName: true, lastName: true } } },
        });
        if (!interview) return res.status(404).json({ status: 'error', message: 'Собеседование не найдено' });
        await prisma.interview.delete({ where: { id: req.params.id } });
        await logHrActivity(
            req.user.userId,
            'INTERVIEW',
            interview.id,
            'DELETED',
            `Удалено собеседование с ${interview.candidate.firstName} ${interview.candidate.lastName}`,
        );
        await logHrActivity(
            req.user.userId,
            'CANDIDATE',
            interview.candidateId,
            'INTERVIEW_DELETED',
            `Удалено собеседование «${interview.title}»`,
        );
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete interview error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить собеседование' });
    }
};

export const getTimeOffRequests = async (req, res) => {
    try {
        const requests = await prisma.timeOffRequest.findMany({
            where: isHrManager(req.user.role)
                ? {}
                : req.user.role === 'DEPARTMENT_MANAGER'
                    ? { user: { department: req.user.department || '__no_department__' } }
                    : { userId: req.user.userId },
            include: {
                user: { select: { id: true, name: true, position: true, department: true } },
                reviewer: { select: { id: true, name: true } },
            },
            orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
        });
        res.json({ status: 'success', requests });
    } catch (error) {
        console.error('Get time off error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить заявки на отпуск' });
    }
};

export const createTimeOffRequest = async (req, res) => {
    const { type, startDate, endDate, reason } = req.body;
    if (!timeOffTypes.includes(type) || !startDate || !endDate) {
        return res.status(400).json({ status: 'error', message: 'Выберите тип отсутствия и период' });
    }
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
        return res.status(400).json({ status: 'error', message: 'Проверьте даты заявки' });
    }
    try {
        const conflict = await prisma.timeOffRequest.findFirst({
            where: {
                userId: req.user.userId,
                status: { in: ['PENDING', 'APPROVED'] },
                startDate: { lte: end },
                endDate: { gte: start },
            },
            select: { id: true },
        });
        if (conflict) {
            return res.status(409).json({ status: 'error', message: 'У вас уже есть заявка на этот период' });
        }
        const request = await prisma.timeOffRequest.create({
            data: {
                type,
                startDate: start,
                endDate: end,
                reason: reason?.trim() || null,
                userId: req.user.userId,
            },
        });
        await logHrActivity(req.user.userId, 'TIME_OFF', request.id, 'REQUESTED', 'Подана заявка на отсутствие');
        await notifyHrAdmins(req.user.userId, 'TIME_OFF_REQUEST', 'Новая заявка на отпуск ожидает рассмотрения', 'TIME_OFF', request.id);
        const requester = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { department: true },
        });
        if (requester?.department) {
            const departmentManagers = await prisma.user.findMany({
                where: {
                    role: 'DEPARTMENT_MANAGER',
                    department: requester.department,
                    id: { not: req.user.userId },
                },
                select: { id: true },
            });
            await Promise.all(departmentManagers.map((manager) => notifyHrUser(
                manager.id,
                'TIME_OFF_REQUEST',
                'Новая заявка на отпуск сотрудника вашего отдела',
                'TIME_OFF',
                request.id,
            )));
        }
        res.status(201).json({ status: 'success', request });
    } catch (error) {
        console.error('Create time off error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось подать заявку' });
    }
};

export const reviewTimeOffRequest = async (req, res) => {
    const { status } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
        return res.status(400).json({ status: 'error', message: 'Укажите решение по заявке' });
    }
    try {
        const existing = await prisma.timeOffRequest.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ status: 'error', message: 'Заявка не найдена' });
        if (existing.userId === req.user.userId) {
            return res.status(403).json({ status: 'error', message: 'Нельзя согласовать собственную заявку' });
        }
        if (req.user.role === 'DEPARTMENT_MANAGER') {
            const employee = await prisma.user.findUnique({
                where: { id: existing.userId },
                select: { department: true },
            });
            if (!employee || employee.department !== req.user.department) {
                return res.status(403).json({ status: 'error', message: 'Можно рассматривать заявки только своего отдела' });
            }
        }
        if (existing.status !== 'PENDING') {
            return res.status(409).json({ status: 'error', message: 'Эта заявка уже рассмотрена' });
        }
        const request = await prisma.timeOffRequest.update({
            where: { id: req.params.id },
            data: { status, reviewerId: req.user.userId, reviewedAt: new Date() },
        });
        const message = status === 'APPROVED' ? 'Заявка на отпуск одобрена' : 'Заявка на отпуск отклонена';
        await logHrActivity(req.user.userId, 'TIME_OFF', request.id, status, message);
        await notifyHrUser(request.userId, `TIME_OFF_${status}`, message, 'TIME_OFF', request.id);
        res.json({ status: 'success', request });
    } catch (error) {
        console.error('Review time off error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обработать заявку' });
    }
};
