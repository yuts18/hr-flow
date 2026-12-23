import prisma from '../db.js';
import { logHrActivity, notifyHrUser } from '../services/hrActivity.js';
import { anonymizeExpiredCandidates } from '../services/candidateRetention.js';
import { canRecruit, isHrManager } from '../utils/hrPermissions.js';

const timeOffStatuses = ['PENDING', 'APPROVED', 'REJECTED'];
const interviewStatuses = ['PLANNED', 'COMPLETED', 'CANCELLED'];

async function getVisibleEmployeeWhere(user) {
    if (isHrManager(user.role)) return { role: { not: 'ADMIN' } };
    if (user.role === 'RECRUITER') return { role: { not: 'ADMIN' } };
    if (user.role === 'DEPARTMENT_MANAGER') {
        return { role: { not: 'ADMIN' }, department: user.department || '__no_department__' };
    }
    return { id: user.userId };
}

export const getHrCalendar = async (req, res) => {
    try {
        const canSeeRecruitment = ['ADMIN', 'HR_MANAGER', 'RECRUITER'].includes(req.user.role);
        const start = req.query.from ? new Date(req.query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const end = req.query.to ? new Date(req.query.to) : new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
            return res.status(400).json({ status: 'error', message: 'Некорректный диапазон календаря' });
        }
        const status = req.query.status && req.query.status !== 'ALL' ? req.query.status : null;
        if (status && ![...interviewStatuses, ...timeOffStatuses].includes(status)) {
            return res.status(400).json({ status: 'error', message: 'Некорректный статус события' });
        }
        const vacancyId = req.query.vacancyId && req.query.vacancyId !== 'ALL' ? req.query.vacancyId : null;
        if (vacancyId && !canSeeRecruitment) {
            return res.status(403).json({ status: 'error', message: 'Нет доступа к фильтру вакансий' });
        }

        let selectedUserId = req.query.userId && req.query.userId !== 'ALL' ? req.query.userId : null;
        const visibleEmployeeWhere = await getVisibleEmployeeWhere(req.user);
        if (selectedUserId) {
            if (isHrManager(req.user.role) || req.user.role === 'RECRUITER') {
                const employee = await prisma.user.findFirst({
                    where: { id: selectedUserId, ...visibleEmployeeWhere },
                    select: { id: true },
                });
                if (!employee) return res.status(403).json({ status: 'error', message: 'Нет доступа к этому сотруднику' });
            } else if (req.user.role === 'DEPARTMENT_MANAGER') {
                const employee = await prisma.user.findFirst({
                    where: { id: selectedUserId, role: { not: 'ADMIN' }, department: req.user.department || '__no_department__' },
                    select: { id: true },
                });
                if (!employee) return res.status(403).json({ status: 'error', message: 'Нет доступа к этому сотруднику' });
            } else if (selectedUserId !== req.user.userId) {
                return res.status(403).json({ status: 'error', message: 'Можно просматривать только свои события' });
            }
        }

        const interviewWhere = {
            scheduledAt: { gte: start, lte: end },
            ...(status && interviewStatuses.includes(status) ? { status } : {}),
            ...(!canSeeRecruitment ? { interviewerId: req.user.userId } : {}),
            ...(canSeeRecruitment && selectedUserId ? { interviewerId: selectedUserId } : {}),
            ...(vacancyId ? {
                candidate: {
                    OR: [
                        { vacancyId },
                        { applications: { some: { vacancyId } } },
                    ],
                },
            } : {}),
        };
        const requestUserWhere = isHrManager(req.user.role)
            ? {}
            : req.user.role === 'DEPARTMENT_MANAGER'
                ? { user: { department: req.user.department || '__no_department__' } }
                : { userId: req.user.userId };
        const timeOffWhere = {
            ...requestUserWhere,
            startDate: { lte: end },
            endDate: { gte: start },
            ...(status && timeOffStatuses.includes(status) ? { status } : {}),
            ...((isHrManager(req.user.role) || req.user.role === 'DEPARTMENT_MANAGER') && selectedUserId
                ? { userId: selectedUserId }
                : {}),
        };

        const [interviews, requests] = await Promise.all([
            status && timeOffStatuses.includes(status)
                ? Promise.resolve([])
                : prisma.interview.findMany({
                    where: interviewWhere,
                    include: {
                        candidate: {
                            select: {
                                id: true,
                                firstName: true,
                                lastName: true,
                                position: true,
                                vacancy: { select: { title: true } },
                                applications: { select: { vacancy: { select: { title: true } } } },
                            },
                        },
                        interviewer: { select: { id: true, name: true, department: true } },
                    },
                    orderBy: { scheduledAt: 'asc' },
                    take: 500,
                }),
            status && interviewStatuses.includes(status)
                ? Promise.resolve([])
                : prisma.timeOffRequest.findMany({
                    where: timeOffWhere,
                    include: {
                        user: { select: { id: true, name: true, department: true } },
                        reviewer: { select: { name: true } },
                    },
                    orderBy: { startDate: 'asc' },
                    take: 500,
                }),
        ]);

        const events = [
            ...interviews.map((interview) => ({
                id: interview.id,
                type: 'INTERVIEW',
                title: `${interview.candidate.firstName} ${interview.candidate.lastName}`,
                start: interview.scheduledAt,
                end: interview.scheduledAt,
                status: interview.status,
                interviewType: interview.type,
                candidatePosition: interview.candidate.position,
                vacancyName: interview.candidate.vacancy?.title
                    || interview.candidate.applications.map((application) => application.vacancy?.title).filter(Boolean).join(', ')
                    || 'Вакансия не указана',
                employee: interview.interviewer?.name || 'Интервьюер не назначен',
                employeeId: interview.interviewerId,
            })),
            ...requests.filter((request) => !vacancyId).map((request) => ({
                id: request.id,
                type: 'TIME_OFF',
                title: request.user.name,
                start: request.startDate,
                end: request.endDate,
                status: request.status,
                timeOffType: request.type,
                employee: request.user.name,
                employeeId: request.userId,
                department: request.user.department,
            })),
        ].sort((a, b) => new Date(a.start) - new Date(b.start));

        res.json({ status: 'success', events });
    } catch (error) {
        console.error('Get HR calendar error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить календарь команды' });
    }
};

export const getOnboardingItems = async (req, res) => {
    try {
        const employeeWhere = await getVisibleEmployeeWhere(req.user);
        const items = await prisma.onboardingItem.findMany({
            where: { employee: employeeWhere },
            include: {
                employee: { select: { id: true, name: true, department: true, position: true } },
                createdBy: { select: { id: true, name: true } },
            },
            orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
        });
        res.json({ status: 'success', items });
    } catch (error) {
        console.error('Get onboarding items error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить чек-листы адаптации' });
    }
};

export const createOnboardingItem = async (req, res) => {
    const { employeeId, title, description, dueDate } = req.body;
    if (!employeeId || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ status: 'error', message: 'Выберите сотрудника и укажите задачу адаптации' });
    }
    try {
        const employee = await prisma.user.findFirst({
            where: { id: employeeId, role: { not: 'ADMIN' } },
            select: { id: true, name: true, department: true },
        });
        if (!employee) return res.status(404).json({ status: 'error', message: 'Сотрудник не найден' });
        if (req.user.role === 'DEPARTMENT_MANAGER' && employee.department !== req.user.department) {
            return res.status(403).json({ status: 'error', message: 'Можно назначать чек-листы только своему отделу' });
        }
        const parsedDueDate = dueDate ? new Date(dueDate) : null;
        if (parsedDueDate && Number.isNaN(parsedDueDate.getTime())) {
            return res.status(400).json({ status: 'error', message: 'Некорректный срок выполнения' });
        }
        const item = await prisma.onboardingItem.create({
            data: {
                employeeId,
                title: title.trim(),
                description: description?.trim() || null,
                dueDate: parsedDueDate,
                createdById: req.user.userId,
            },
            include: { employee: { select: { id: true, name: true } } },
        });
        await logHrActivity(req.user.userId, 'ONBOARDING', item.id, 'CREATED', `Добавлен шаг адаптации для ${employee.name}: ${item.title}`);
        await notifyHrUser(employeeId, 'ONBOARDING', `В ваш план адаптации добавлена задача «${item.title}»`, 'ONBOARDING', item.id);
        res.status(201).json({ status: 'success', item });
    } catch (error) {
        console.error('Create onboarding item error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось добавить шаг адаптации' });
    }
};

export const updateOnboardingItem = async (req, res) => {
    const { status, title, description, dueDate, employeeId } = req.body;
    if (status !== undefined && !['TODO', 'IN_PROGRESS', 'DONE'].includes(status)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный статус шага адаптации' });
    }
    try {
        const existing = await prisma.onboardingItem.findUnique({
            where: { id: req.params.id },
            include: { employee: { select: { id: true, department: true, name: true } } },
        });
        if (!existing) return res.status(404).json({ status: 'error', message: 'Шаг адаптации не найден' });
        const isManager = isHrManager(req.user.role);
        const isDepartmentManager = req.user.role === 'DEPARTMENT_MANAGER'
            && existing.employee.department === req.user.department;
        const isEmployee = existing.employeeId === req.user.userId;
        if (!isManager && !isDepartmentManager && !isEmployee) {
            return res.status(403).json({ status: 'error', message: 'Нет доступа к этому чек-листу' });
        }
        if (isEmployee && !isManager && !isDepartmentManager) {
            if (Object.keys(req.body).some((key) => key !== 'status') || !['IN_PROGRESS', 'DONE'].includes(status)) {
                return res.status(403).json({ status: 'error', message: 'Сотрудник может только обновить статус своего шага адаптации' });
            }
        }
        const data = {};
        if (status !== undefined) data.status = status;
        if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
            return res.status(400).json({ status: 'error', message: 'Название шага не может быть пустым' });
        }
        if (title !== undefined) data.title = title.trim();
        if (description !== undefined) data.description = description?.trim() || null;
        if (employeeId !== undefined) {
            const employee = await prisma.user.findFirst({ where: { id: employeeId, role: { not: 'ADMIN' } }, select: { id: true, department: true } });
            if (!employee) return res.status(404).json({ status: 'error', message: 'Сотрудник не найден' });
            if (req.user.role === 'DEPARTMENT_MANAGER' && employee.department !== req.user.department) {
                return res.status(403).json({ status: 'error', message: 'Нельзя перенести задачу в другой отдел' });
            }
            data.employeeId = employeeId;
        }
        if (dueDate !== undefined) {
            const parsedDate = dueDate ? new Date(dueDate) : null;
            if (parsedDate && Number.isNaN(parsedDate.getTime())) {
                return res.status(400).json({ status: 'error', message: 'Некорректный срок' });
            }
            data.dueDate = parsedDate;
        }
        if (status === 'DONE') data.completedAt = new Date();
        if (status && status !== 'DONE' && existing.status === 'DONE') data.completedAt = null;
        const item = await prisma.onboardingItem.update({
            where: { id: req.params.id },
            data,
            include: { employee: { select: { id: true, name: true, department: true } } },
        });
        await logHrActivity(req.user.userId, 'ONBOARDING', item.id, 'UPDATED', `${item.employee.name}: ${item.title} — ${item.status}`);
        res.json({ status: 'success', item });
    } catch (error) {
        console.error('Update onboarding item error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить шаг адаптации' });
    }
};

export const deleteOnboardingItem = async (req, res) => {
    try {
        const item = await prisma.onboardingItem.findUnique({
            where: { id: req.params.id },
            include: { employee: { select: { name: true, department: true } } },
        });
        if (!item) return res.status(404).json({ status: 'error', message: 'Шаг адаптации не найден' });
        if (!isHrManager(req.user.role) && !(req.user.role === 'DEPARTMENT_MANAGER' && item.employee.department === req.user.department)) {
            return res.status(403).json({ status: 'error', message: 'Нет доступа к удалению этого шага' });
        }
        await prisma.onboardingItem.delete({ where: { id: req.params.id } });
        await logHrActivity(req.user.userId, 'ONBOARDING', item.id, 'DELETED', `Удалён шаг адаптации для ${item.employee.name}: ${item.title}`);
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete onboarding item error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить шаг адаптации' });
    }
};

export const getOnboardingTemplates = async (_req, res) => {
    try {
        const templates = await prisma.onboardingTemplate.findMany({
            include: { items: { orderBy: { sortOrder: 'asc' } } },
            orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        });
        res.json({ status: 'success', templates });
    } catch (error) {
        console.error('Get onboarding templates error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить шаблоны адаптации' });
    }
};

export const createOnboardingTemplate = async (req, res) => {
    const { name, targetRole, department, isDefault } = req.body;
    const allowedRoles = ['EMPLOYEE', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'];
    if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ status: 'error', message: 'Укажите название шаблона' });
    }
    if (targetRole && !allowedRoles.includes(targetRole)) {
        return res.status(400).json({ status: 'error', message: 'Некорректная роль для шаблона' });
    }
    try {
        const template = await prisma.$transaction(async (tx) => {
            if (isDefault) {
                await tx.onboardingTemplate.updateMany({ data: { isDefault: false } });
            }
            return tx.onboardingTemplate.create({
                data: {
                    name: name.trim(),
                    targetRole: targetRole || null,
                    department: department?.trim() || null,
                    isDefault: Boolean(isDefault),
                    createdById: req.user.userId,
                },
                include: { items: true },
            });
        });
        await logHrActivity(req.user.userId, 'ONBOARDING_TEMPLATE', template.id, 'CREATED', `Создан шаблон адаптации «${template.name}»`);
        res.status(201).json({ status: 'success', template });
    } catch (error) {
        console.error('Create onboarding template error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось создать шаблон адаптации' });
    }
};

export const updateOnboardingTemplate = async (req, res) => {
    const { name, targetRole, department, isDefault, active } = req.body;
    const allowedRoles = ['EMPLOYEE', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'];
    if (targetRole && !allowedRoles.includes(targetRole)) {
        return res.status(400).json({ status: 'error', message: 'Некорректная роль для шаблона' });
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
        return res.status(400).json({ status: 'error', message: 'Название шаблона не может быть пустым' });
    }
    try {
        const template = await prisma.$transaction(async (tx) => {
            if (isDefault === true) {
                await tx.onboardingTemplate.updateMany({
                    where: { id: { not: req.params.id } },
                    data: { isDefault: false },
                });
            }
            return tx.onboardingTemplate.update({
                where: { id: req.params.id },
                data: {
                    ...(name !== undefined && { name: name.trim() }),
                    ...(targetRole !== undefined && { targetRole: targetRole || null }),
                    ...(department !== undefined && { department: department?.trim() || null }),
                    ...(isDefault !== undefined && { isDefault }),
                    ...(active !== undefined && { active }),
                },
                include: { items: { orderBy: { sortOrder: 'asc' } } },
            });
        });
        await logHrActivity(req.user.userId, 'ONBOARDING_TEMPLATE', template.id, 'UPDATED', `Обновлён шаблон адаптации «${template.name}»`);
        res.json({ status: 'success', template });
    } catch (error) {
        console.error('Update onboarding template error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить шаблон' });
    }
};

export const deleteOnboardingTemplate = async (req, res) => {
    try {
        const template = await prisma.onboardingTemplate.findUnique({ where: { id: req.params.id } });
        if (!template) return res.status(404).json({ status: 'error', message: 'Шаблон не найден' });
        if (template.isDefault) {
            return res.status(409).json({ status: 'error', message: 'Сначала назначьте другой шаблон основным' });
        }
        await prisma.onboardingTemplate.delete({ where: { id: req.params.id } });
        await logHrActivity(req.user.userId, 'ONBOARDING_TEMPLATE', template.id, 'DELETED', `Удалён шаблон «${template.name}»`);
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete onboarding template error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить шаблон' });
    }
};

export const createOnboardingTemplateItem = async (req, res) => {
    const { title, description, daysAfterStart } = req.body;
    if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ status: 'error', message: 'Укажите название пункта чек-листа' });
    }
    const days = Number(daysAfterStart ?? 0);
    if (!Number.isInteger(days) || days < 0 || days > 3650) {
        return res.status(400).json({ status: 'error', message: 'Срок должен быть от 0 до 3650 дней от даты выхода' });
    }
    try {
        const template = await prisma.onboardingTemplate.findUnique({ where: { id: req.params.templateId }, select: { id: true } });
        if (!template) return res.status(404).json({ status: 'error', message: 'Шаблон не найден' });
        const maxOrder = await prisma.onboardingTemplateItem.aggregate({
            where: { templateId: template.id },
            _max: { sortOrder: true },
        });
        const item = await prisma.onboardingTemplateItem.create({
            data: {
                templateId: template.id,
                title: title.trim(),
                description: description?.trim() || null,
                daysAfterStart: days,
                sortOrder: (maxOrder._max.sortOrder || 0) + 1,
            },
        });
        res.status(201).json({ status: 'success', item });
    } catch (error) {
        console.error('Create onboarding template item error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось добавить пункт шаблона' });
    }
};

export const updateOnboardingTemplateItem = async (req, res) => {
    const { title, description, daysAfterStart, sortOrder } = req.body;
    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
        return res.status(400).json({ status: 'error', message: 'Название пункта не может быть пустым' });
    }
    const days = daysAfterStart === undefined ? undefined : Number(daysAfterStart);
    if (days !== undefined && (!Number.isInteger(days) || days < 0 || days > 3650)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный срок пункта' });
    }
    try {
        const item = await prisma.onboardingTemplateItem.update({
            where: { id: req.params.itemId, templateId: req.params.templateId },
            data: {
                ...(title !== undefined && { title: title.trim() }),
                ...(description !== undefined && { description: description?.trim() || null }),
                ...(days !== undefined && { daysAfterStart: days }),
                ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
            },
        });
        res.json({ status: 'success', item });
    } catch (error) {
        console.error('Update onboarding template item error:', error);
        res.status(404).json({ status: 'error', message: 'Пункт шаблона не найден' });
    }
};

export const deleteOnboardingTemplateItem = async (req, res) => {
    try {
        const item = await prisma.onboardingTemplateItem.findFirst({
            where: { id: req.params.itemId, templateId: req.params.templateId },
            select: { id: true },
        });
        if (!item) return res.status(404).json({ status: 'error', message: 'Пункт шаблона не найден' });
        await prisma.onboardingTemplateItem.delete({ where: { id: item.id } });
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Delete onboarding template item error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось удалить пункт шаблона' });
    }
};
export const getHrSettings = async (_req, res) => {
    try {
        const settings = await prisma.hrSettings.upsert({
            where: { id: 'default' },
            create: { id: 'default' },
            update: {},
        });
        const expiredCount = await prisma.candidate.count({
            where: { stage: 'REJECTED', anonymizedAt: null, retentionAt: { lte: new Date() } },
        });
        res.json({ status: 'success', settings, expiredCount });
    } catch (error) {
        console.error('Get HR settings error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить настройки HR-данных' });
    }
};

export const updateHrSettings = async (req, res) => {
    const { candidateRetentionDays, autoAnonymize } = req.body;
    if (!Number.isInteger(candidateRetentionDays) || candidateRetentionDays < 30 || candidateRetentionDays > 3650) {
        return res.status(400).json({ status: 'error', message: 'Срок хранения должен быть от 30 до 3650 дней' });
    }
    if (typeof autoAnonymize !== 'boolean') {
        return res.status(400).json({ status: 'error', message: 'Укажите, включить ли автоматическое обезличивание' });
    }
    try {
        const settings = await prisma.hrSettings.upsert({
            where: { id: 'default' },
            create: { id: 'default', candidateRetentionDays, autoAnonymize, updatedById: req.user.userId },
            update: { candidateRetentionDays, autoAnonymize, updatedById: req.user.userId },
        });
        const retentionAt = new Date(Date.now() + candidateRetentionDays * 86400000);
        await prisma.candidate.updateMany({
            where: { stage: 'REJECTED', anonymizedAt: null, retentionAt: null },
            data: { retentionAt },
        });
        await logHrActivity(req.user.userId, 'HR_SETTINGS', 'default', 'UPDATED', `Срок хранения кандидатов: ${candidateRetentionDays} дней`);
        res.json({ status: 'success', settings });
    } catch (error) {
        console.error('Update HR settings error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось сохранить настройки' });
    }
};

export const runCandidateRetention = async (req, res) => {
    try {
        const result = await anonymizeExpiredCandidates({ force: true });
        await logHrActivity(req.user.userId, 'HR_SETTINGS', 'default', 'RETENTION_RUN', `Обезличено кандидатов: ${result.anonymized}`);
        res.json({ status: 'success', anonymized: result.anonymized });
    } catch (error) {
        console.error('Run candidate retention error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось выполнить обработку сроков хранения' });
    }
};

function csvEscape(value) {
    const string = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+\-@]/.test(string) ? `'${string}` : string;
    return `"${safe.replaceAll('"', '""')}"`;
}

export const exportHrData = async (req, res) => {
    const { dataset } = req.params;
    const isManager = isHrManager(req.user.role);
    try {
        let headers;
        let rows;
        if (dataset === 'candidates') {
            if (!canRecruit(req.user.role)) return res.status(403).json({ status: 'error', message: 'Нет доступа к данным кандидатов' });
            const candidates = await prisma.candidate.findMany({
                where: { archivedAt: null },
                include: {
                    vacancy: { select: { title: true } },
                    applications: { include: { vacancy: { select: { title: true } } } },
                },
                orderBy: { updatedAt: 'desc' },
            });
            headers = ['Имя', 'Фамилия', 'Должность', 'Email', 'Телефон', 'Этап', 'Вакансии', 'Источник', 'Дата добавления'];
            rows = candidates.map((candidate) => [
                candidate.firstName,
                candidate.lastName,
                candidate.position,
                candidate.email,
                candidate.phone,
                candidate.stage,
                [...new Set([candidate.vacancy?.title, ...candidate.applications.map((application) => application.vacancy?.title)].filter(Boolean))].join('; '),
                candidate.source,
                candidate.createdAt.toISOString(),
            ]);
            await logHrActivity(req.user.userId, 'DATA_EXPORT', 'CANDIDATES', 'EXPORTED', `Экспортировано кандидатов: ${candidates.length}`);
        } else if (dataset === 'vacancies') {
            if (!canRecruit(req.user.role)) return res.status(403).json({ status: 'error', message: 'Нет доступа к вакансиям' });
            const vacancies = await prisma.vacancy.findMany({
                where: { archivedAt: null },
                include: { _count: { select: { candidates: true, hhApplications: true } } },
                orderBy: { createdAt: 'desc' },
            });
            headers = ['Вакансия', 'Отдел', 'Статус', 'Локация', 'Тип занятости', 'Кандидатов/откликов', 'Источник'];
            rows = vacancies.map((vacancy) => [vacancy.title, vacancy.department, vacancy.status, vacancy.location, vacancy.employmentType, vacancy._count.candidates + vacancy._count.hhApplications, vacancy.source]);
            await logHrActivity(req.user.userId, 'DATA_EXPORT', 'VACANCIES', 'EXPORTED', `Экспортировано вакансий: ${vacancies.length}`);
        } else if (dataset === 'employees') {
            if (!isManager) return res.status(403).json({ status: 'error', message: 'Экспорт команды доступен только HR-менеджерам' });
            const employees = await prisma.user.findMany({
                where: { role: { not: 'ADMIN' } },
                select: { name: true, email: true, role: true, position: true, department: true, startDate: true },
                orderBy: { name: 'asc' },
            });
            headers = ['Имя', 'Email', 'Роль', 'Должность', 'Отдел', 'Дата начала'];
            rows = employees.map((employee) => [employee.name, employee.email, employee.role, employee.position, employee.department, employee.startDate?.toISOString()]);
            await logHrActivity(req.user.userId, 'DATA_EXPORT', 'EMPLOYEES', 'EXPORTED', `Экспортировано профилей сотрудников: ${employees.length}`);
        } else if (dataset === 'time-off') {
            const where = isManager
                ? {}
                : req.user.role === 'DEPARTMENT_MANAGER'
                    ? { user: { department: req.user.department || '__no_department__' } }
                    : { userId: req.user.userId };
            const requests = await prisma.timeOffRequest.findMany({
                where,
                include: { user: { select: { name: true, department: true } } },
                orderBy: { startDate: 'desc' },
            });
            headers = ['Сотрудник', 'Отдел', 'Тип', 'Статус', 'С', 'По', 'Причина'];
            rows = requests.map((request) => [request.user.name, request.user.department, request.type, request.status, request.startDate.toISOString(), request.endDate.toISOString(), request.reason]);
            await logHrActivity(req.user.userId, 'DATA_EXPORT', 'TIME_OFF', 'EXPORTED', `Экспортировано заявок: ${requests.length}`);
        } else {
            return res.status(400).json({ status: 'error', message: 'Неизвестный тип экспорта' });
        }
        const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n')}`;
        const date = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="hr-${dataset}-${date}.csv"`);
        res.send(csv);
    } catch (error) {
        console.error('Export HR data error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось подготовить экспорт' });
    }
};
