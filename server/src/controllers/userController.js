import prisma from '../db.js';
import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { logHrActivity } from '../services/hrActivity.js';

export const getEmployees = async (req, res) => {
    try {
        const where = req.user.role === 'DEPARTMENT_MANAGER'
            ? { role: { not: 'ADMIN' }, department: req.user.department || '__no_department__' }
            : { role: { not: 'ADMIN' } };
        const employees = await prisma.user.findMany({
            where,
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                position: true,
                department: true,
                startDate: true,
            },
            orderBy: { name: 'asc' },
        });
        res.json({ status: 'success', employees });
    } catch (error) {
        console.error('Get employees error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить сотрудников' });
    }
};

export const updateEmployeePosition = async (req, res) => {
    const { id } = req.params;
    const { position, department, startDate, role } = req.body;

    if (position !== undefined && (typeof position !== 'string' || !position.trim())) {
        return res.status(400).json({
            status: 'error',
            message: 'Должность не может быть пустой',
        });
    }
    if (department !== undefined && department !== null && typeof department !== 'string') {
        return res.status(400).json({ status: 'error', message: 'Отдел должен быть строкой' });
    }
    if (role !== undefined && !['EMPLOYEE', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'].includes(role)) {
        return res.status(400).json({ status: 'error', message: 'Некорректная роль сотрудника' });
    }
    const parsedStartDate = startDate === undefined || startDate === null || startDate === ''
        ? startDate
        : new Date(startDate);
    if (parsedStartDate instanceof Date && Number.isNaN(parsedStartDate.getTime())) {
        return res.status(400).json({ status: 'error', message: 'Некорректная дата начала работы' });
    }

    try {
        const employee = await prisma.user.findFirst({
            where: { id, role: { not: 'ADMIN' } },
            select: { id: true },
        });
        if (!employee) {
            return res.status(404).json({ status: 'error', message: 'Сотрудник не найден' });
        }

        const updatedEmployee = await prisma.user.update({
            where: { id },
            data: {
                ...(position !== undefined && { position: position.trim() }),
                ...(department !== undefined && { department: department?.trim() || null }),
                ...(startDate !== undefined && { startDate: parsedStartDate || null }),
                ...(role !== undefined && { role }),
            },
            select: { id: true, name: true, email: true, position: true, department: true, startDate: true },
        });
        await logHrActivity(req.user.userId, 'EMPLOYEE', id, 'UPDATED', `Обновлён профиль сотрудника ${updatedEmployee.name}`);
        res.json({ status: 'success', employee: updatedEmployee });
    } catch (error) {
        console.error('Update employee position error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось изменить должность' });
    }
};

export const createEmployee = async (req, res) => {
    const { name, email, position, department, startDate, role, onboardingTemplateId } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim()) {
        return res.status(400).json({ status: 'error', message: 'Укажите имя и email сотрудника' });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        const existing = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
        if (existing) {
            return res.status(409).json({ status: 'error', message: 'Пользователь с таким email уже существует' });
        }

        const parsedStartDate = startDate ? new Date(startDate) : null;
        if (parsedStartDate && Number.isNaN(parsedStartDate.getTime())) {
            return res.status(400).json({ status: 'error', message: 'Некорректная дата начала работы' });
        }
        const temporaryPassword = randomBytes(9).toString('base64url');
        const allowedRoles = ['EMPLOYEE', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'];
        if (role !== undefined && !allowedRoles.includes(role)) {
            return res.status(400).json({ status: 'error', message: 'Некорректная роль сотрудника' });
        }
        const employee = await prisma.user.create({
            data: {
                name: name.trim(),
                email: normalizedEmail,
                position: typeof position === 'string' && position.trim() ? position.trim() : 'Сотрудник',
                department: typeof department === 'string' && department.trim() ? department.trim() : null,
                startDate: parsedStartDate,
                passwordHash: await bcrypt.hash(temporaryPassword, 10),
                role: role || 'EMPLOYEE',
            },
            select: { id: true, name: true, email: true, position: true, department: true, startDate: true },
        });
        let template = onboardingTemplateId
            ? await prisma.onboardingTemplate.findFirst({
                where: { id: onboardingTemplateId, active: true },
                include: { items: { orderBy: { sortOrder: 'asc' } } },
            })
            : null;
        if (!template && !onboardingTemplateId) {
            const selectedRole = role || 'EMPLOYEE';
            const selectedDepartment = typeof department === 'string' && department.trim() ? department.trim() : null;
            template = await prisma.onboardingTemplate.findFirst({
                where: {
                    active: true,
                    targetRole: selectedRole,
                    department: selectedDepartment,
                },
                include: { items: { orderBy: { sortOrder: 'asc' } } },
            }) || await prisma.onboardingTemplate.findFirst({
                where: { active: true, targetRole: selectedRole, department: null },
                include: { items: { orderBy: { sortOrder: 'asc' } } },
            }) || await prisma.onboardingTemplate.findFirst({
                where: { active: true, targetRole: null, department: null },
                orderBy: { isDefault: 'desc' },
                include: { items: { orderBy: { sortOrder: 'asc' } } },
            });
        }
        if (onboardingTemplateId && !template) {
            await prisma.user.delete({ where: { id: employee.id } });
            return res.status(400).json({ status: 'error', message: 'Выбранный шаблон адаптации не найден или отключён' });
        }
        if (template?.targetRole && template.targetRole !== (role || 'EMPLOYEE')) {
            await prisma.user.delete({ where: { id: employee.id } });
            return res.status(400).json({ status: 'error', message: 'Шаблон не подходит для выбранной роли' });
        }
        if (template?.department && template.department !== employee.department) {
            await prisma.user.delete({ where: { id: employee.id } });
            return res.status(400).json({ status: 'error', message: 'Шаблон не подходит для выбранного отдела' });
        }
        let onboardingItemCount = 0;
        if (template?.items.length) {
            const start = parsedStartDate || new Date();
            await prisma.onboardingItem.createMany({
                data: template.items.map((item) => ({
                    title: item.title,
                    description: item.description,
                    dueDate: new Date(start.getTime() + item.daysAfterStart * 86400000),
                    employeeId: employee.id,
                    createdById: req.user.userId,
                    templateItemId: item.id,
                })),
            });
            onboardingItemCount = template.items.length;
        }
        await logHrActivity(req.user.userId, 'EMPLOYEE', employee.id, 'INVITED', `В команду приглашён сотрудник ${employee.name}`);
        if (onboardingItemCount) {
            await logHrActivity(
                req.user.userId,
                'ONBOARDING',
                employee.id,
                'CREATED_FROM_TEMPLATE',
                `Для сотрудника ${employee.name} создано ${onboardingItemCount} шагов адаптации по шаблону «${template.name}»`,
            );
        }
        res.status(201).json({
            status: 'success',
            employee,
            temporaryPassword,
            onboardingItemCount,
            onboardingTemplate: template?.name || null,
            message: 'Передайте временный пароль сотруднику',
        });
    } catch (error) {
        console.error('Create employee error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось создать приглашение' });
    }
};

export const getMyProfile = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { id: true, name: true, email: true, role: true, position: true, department: true, startDate: true, createdAt: true },
        });
        if (!user) return res.status(404).json({ status: 'error', message: 'Пользователь не найден' });
        res.json({ status: 'success', user });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить профиль' });
    }
};

export const updateMyProfile = async (req, res) => {
    const { name, currentPassword, newPassword } = req.body;
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
        return res.status(400).json({ status: 'error', message: 'Имя не может быть пустым' });
    }
    if (newPassword !== undefined && (typeof newPassword !== 'string' || newPassword.length < 8)) {
        return res.status(400).json({ status: 'error', message: 'Новый пароль должен быть не короче 8 символов' });
    }
    if (newPassword && !currentPassword) {
        return res.status(400).json({ status: 'error', message: 'Для смены пароля укажите текущий пароль' });
    }

    try {
        const existingUser = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!existingUser) return res.status(404).json({ status: 'error', message: 'Пользователь не найден' });
        const data = {};
        if (name !== undefined) data.name = name.trim();
        if (newPassword) {
            const passwordMatches = await bcrypt.compare(currentPassword, existingUser.passwordHash);
            if (!passwordMatches) {
                return res.status(403).json({ status: 'error', message: 'Текущий пароль указан неверно' });
            }
            data.passwordHash = await bcrypt.hash(newPassword, 10);
        }
        if (!Object.keys(data).length) {
            return res.status(400).json({ status: 'error', message: 'Нет данных для изменения' });
        }
        const user = await prisma.user.update({
            where: { id: req.user.userId },
            data,
            select: { id: true, name: true, email: true, role: true, position: true, department: true, startDate: true },
        });
        if (name !== undefined && name.trim() !== existingUser.name) {
            await logHrActivity(req.user.userId, 'EMPLOYEE', user.id, 'PROFILE_UPDATED', 'Сотрудник обновил имя в профиле');
        }
        res.json({ status: 'success', user });
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить профиль' });
    }
};
