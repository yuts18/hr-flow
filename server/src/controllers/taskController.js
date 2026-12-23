import prisma from '../db.js';
import {
    recordTaskActivity,
    sendTaskNotification,
    notifyAdministrators,
} from '../services/taskActivity.js';


export const createTask = async (req, res) => {
    try {
        const {
            title,
            description,
            clientId,
            priority,
            dueDate,
            assignedToId,
        } = req.body;

        // Проверяем название задачи
        if (typeof title !== 'string' || !title.trim()) {
            return res.status(400).json({
                status: 'error',
                message: 'Название задачи обязательно и должно быть строкой',
            });
        }

        // Проверяем ID клиента
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (typeof clientId !== 'string' || !uuidRegex.test(clientId)) {
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный формат ID клиента',
            });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Описание задачи должно быть строкой',
            });
        }

        const allowedPriorities = ['LOW', 'MEDIUM', 'HIGH'];

        if (priority !== undefined && !allowedPriorities.includes(priority)) {
            return res.status(400).json({
                status: 'error',
                message: 'Недопустимый приоритет задачи',
            });
        }

        // Проверяем доступ к клиенту
        const client = await prisma.client.findFirst({
            where: req.user.role === 'ADMIN'
                ? { id: clientId }
                : {
                    id: clientId,
                    assignedToId: req.user.userId,
                },
        });

        if (!client) {
            return res.status(404).json({
                status: 'error',
                message: 'Клиент не найден',
            });
        }

        // Проверяем дату выполнения
        let parsedDueDate = null;

        if (dueDate !== undefined && dueDate !== null && dueDate !== '') {
            parsedDueDate = new Date(dueDate);

            if (isNaN(parsedDueDate.getTime())) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Некорректная дата выполнения',
                });
            }
        }

        // Только ADMIN создаёт задачи и назначает исполнителей.
        const taskAssigneeId = assignedToId || null;

        if (taskAssigneeId && !uuidRegex.test(taskAssigneeId)) {
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный ID исполнителя',
            });
        }

        if (taskAssigneeId) {
            const employee = await prisma.user.findFirst({
                where: {
                    id: taskAssigneeId,
                    role: 'EMPLOYEE',
                },
            });

            if (!employee) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Сотрудник не найден',
                });
            }
        }

        // Создаём задачу
        const newTask = await prisma.task.create({
            data: {
                title: title.trim(),
                description,
                priority,
                dueDate: parsedDueDate,
                clientId,
                assignedToId: taskAssigneeId,
            },
            include: {
                client: true,
                assignedTo: { select: { id: true, name: true, email: true, position: true } },
                comments: {
                    include: {
                        author: { select: { id: true, name: true, role: true, position: true } },
                    },
                    orderBy: { createdAt: 'asc' },
                },
            },
        });
        await recordTaskActivity(newTask.id, req.user.userId, 'CREATED', 'Задача создана');
        if (taskAssigneeId) {
            await recordTaskActivity(newTask.id, req.user.userId, 'ASSIGNED', `Задача назначена сотруднику ${newTask.assignedTo?.name || ''}`.trim());
            await sendTaskNotification(taskAssigneeId, newTask.id, 'ASSIGNED', `Вам назначена задача «${newTask.title}»`);
        }

        res.status(201).json({
            status: 'success',
            message: 'Задача успешно создана',
            task: newTask,
        });

    } catch (error) {
        console.error('Create task error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при создании задачи',
        });
    }
};


export const getTasks = async (req, res) => {
    try {
        const conditions = [];
        if (req.user.role !== 'ADMIN') {
            conditions.push({
                OR: [
                    { assignedToId: req.user.userId },
                    { assignedToId: null },
                ],
            });
        }
        if (req.query.status) {
            if (!['TODO', 'IN_PROGRESS', 'DONE'].includes(req.query.status)) {
                return res.status(400).json({ status: 'error', message: 'Недопустимый статус' });
            }
            conditions.push({ status: req.query.status });
        }
        if (req.query.priority) {
            if (!['LOW', 'MEDIUM', 'HIGH'].includes(req.query.priority)) {
                return res.status(400).json({ status: 'error', message: 'Недопустимый приоритет' });
            }
            conditions.push({ priority: req.query.priority });
        }
        if (req.query.clientId) conditions.push({ clientId: req.query.clientId });
        if (req.query.assignedToId) {
            conditions.push(req.query.assignedToId === 'unassigned'
                ? { assignedToId: null }
                : { assignedToId: req.query.assignedToId });
        }
        if (req.query.search?.trim()) {
            const search = req.query.search.trim().slice(0, 100);
            conditions.push({
                OR: [
                    { title: { contains: search, mode: 'insensitive' } },
                    { description: { contains: search, mode: 'insensitive' } },
                    { client: { is: { name: { contains: search, mode: 'insensitive' } } } },
                ],
            });
        }
        if (req.query.due === 'overdue') {
            const startOfToday = new Date();
            startOfToday.setHours(0, 0, 0, 0);
            conditions.push({ dueDate: { lt: startOfToday }, status: { not: 'DONE' } });
        } else if (req.query.due === 'next7') {
            const startOfToday = new Date();
            startOfToday.setHours(0, 0, 0, 0);
            const endOfWeek = new Date(startOfToday.getTime() + 7 * 86400000);
            endOfWeek.setHours(23, 59, 59, 999);
            conditions.push({ dueDate: { gte: startOfToday, lte: endOfWeek } });
        } else if (req.query.due === 'none') {
            conditions.push({ dueDate: null });
        }
        for (const [queryKey, comparison] of [['dueFrom', 'gte'], ['dueTo', 'lte']]) {
            if (req.query[queryKey]) {
                const date = new Date(req.query[queryKey]);
                if (Number.isNaN(date.getTime())) {
                    return res.status(400).json({ status: 'error', message: 'Некорректный диапазон дат' });
                }
                if (comparison === 'gte') date.setHours(0, 0, 0, 0);
                else date.setHours(23, 59, 59, 999);
                conditions.push({ dueDate: { [comparison]: date } });
            }
        }
        const where = conditions.length ? { AND: conditions } : {};

        const tasks = await prisma.task.findMany({
            where,
            include: {
                client: true,
                assignedTo: { select: { id: true, name: true, email: true, position: true } },
                comments: {
                    include: {
                        author: { select: { id: true, name: true, role: true, position: true } },
                    },
                    orderBy: { createdAt: 'asc' },
                },
                activities: {
                    include: {
                        actor: { select: { id: true, name: true, role: true, position: true } },
                    },
                    orderBy: { createdAt: 'desc' },
                },
                attachments: {
                    include: {
                        uploadedBy: { select: { id: true, name: true } },
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        res.status(200).json({
            status: 'success',
            count: tasks.length,
            tasks,
        });

    } catch (error) {
        console.error('Get tasks error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при получении задач',
        });
    }
};
export const claimTask = async (req, res) => {
    try {
        const { id } = req.params;

        // Забрать задачу может только сотрудник
        if (req.user.role !== 'EMPLOYEE') {
            return res.status(403).json({
                status: 'error',
                message: 'Только сотрудник может принять задачу',
            });
        }

        // Проверяем формат ID
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!uuidRegex.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный формат ID задачи',
            });
        }

        // Разрешаем сотруднику начать только свободную задачу или задачу,
        // которую ADMIN уже назначил именно ему. updateMany защищает от гонки.
        const result = await prisma.task.updateMany({
            where: {
                id,
                status: 'TODO',
                OR: [
                    { assignedToId: null },
                    { assignedToId: req.user.userId },
                ],
            },
            data: {
                assignedToId: req.user.userId,
                status: 'IN_PROGRESS',
            },
        });

        // Если задача уже занята или не найдена
        if (result.count === 0) {
            return res.status(409).json({
                status: 'error',
                message: 'Задача уже занята или недоступна',
            });
        }

        // Получаем обновлённую задачу
        const task = await prisma.task.findUnique({
            where: { id },
            include: {
                client: true,
                assignedTo: { select: { id: true, name: true, email: true, position: true } },
            },
        });
        await recordTaskActivity(task.id, req.user.userId, 'CLAIMED', 'Сотрудник взял задачу в работу');
        await notifyAdministrators(task.id, req.user.userId, 'TASK_CLAIMED', `Задачу «${task.title}» взял сотрудник`);

        res.status(200).json({
            status: 'success',
            message: 'Вы успешно приняли задачу',
            task,
        });

    } catch (error) {
        console.error('Claim task error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при принятии задачи',
        });
    }
};
export const getTaskById = async (req, res) => {
    try {
        const { id } = req.params;

        // Определяем, какие задачи пользователь может просматривать
        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        // Ищем задачу в базе данных
        const task = await prisma.task.findFirst({
            where,
            include: {
                client: true,
                assignedTo: { select: { id: true, name: true, email: true, position: true } },
                comments: {
                    include: {
                        author: { select: { id: true, name: true, role: true, position: true } },
                    },
                    orderBy: { createdAt: 'asc' },
                },
                activities: {
                    include: {
                        actor: { select: { id: true, name: true, role: true, position: true } },
                    },
                    orderBy: { createdAt: 'desc' },
                },
                attachments: {
                    include: {
                        uploadedBy: { select: { id: true, name: true } },
                    },
                    orderBy: { createdAt: 'desc' },
                },
            },
        });

        if (!task) {
            return res.status(404).json({
                status: 'error',
                message: 'Задача не найдена',
            });
        }

        res.status(200).json({
            status: 'success',
            task,
        });

    } catch (error) {
        console.error('Get task error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при получении задачи',
        });
    }
};

export const updateTask = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            title,
            description,
            status,
            priority,
            dueDate,
            assignedToId,
        } = req.body;

        // Проверяем, существует ли задача и есть ли к ней доступ
        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        const task = await prisma.task.findFirst({ where });

        if (!task) {
            return res.status(404).json({
                status: 'error',
                message: 'Задача не найдена',
            });
        }

        // Сотрудник может только отметить выполненной свою задачу.
        // Переход TODO → IN_PROGRESS выполняется через /:id/claim.
        if (req.user.role !== 'ADMIN') {
            if (
                Object.keys(req.body).length !== 1 ||
                status !== 'DONE' ||
                task.status !== 'IN_PROGRESS'
            ) {
                return res.status(403).json({
                    status: 'error',
                    message: 'Сотрудник может только завершить свою задачу в работе',
                });
            }

            const result = await prisma.task.updateMany({
                where: {
                    id,
                    assignedToId: req.user.userId,
                    status: 'IN_PROGRESS',
                },
                data: { status: 'DONE' },
            });

            if (!result.count) {
                return res.status(409).json({
                    status: 'error',
                    message: 'Задача уже изменена или недоступна',
                });
            }
            await recordTaskActivity(id, req.user.userId, 'STATUS_CHANGED', 'Статус изменён на «Выполнена»');
            await notifyAdministrators(id, req.user.userId, 'TASK_COMPLETED', `Задача «${task.title}» выполнена`);

            const completedTask = await prisma.task.findUnique({
                where: { id },
                include: {
                    client: true,
                    assignedTo: { select: { id: true, name: true, email: true, position: true } },
                },
            });
            return res.status(200).json({
                status: 'success',
                message: 'Задача отмечена выполненной',
                task: completedTask,
            });
        }

        // Проверяем название, если оно передано
      if (title !== undefined &&
        (typeof title !== 'string' || !title.trim())) {
        return res.status(400).json({
            status: 'error',
            message: 'Название задачи должно быть непустой строкой',
        });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Описание задачи должно быть строкой',
            });
        }      

        // Проверяем допустимые статусы
        const allowedStatuses = ['TODO', 'IN_PROGRESS', 'DONE'];

        if (status !== undefined && !allowedStatuses.includes(status)) {
            return res.status(400).json({
                status: 'error',
                message: 'Недопустимый статус задачи',
            });
        }

        // Проверяем допустимые приоритеты
        const allowedPriorities = ['LOW', 'MEDIUM', 'HIGH'];

        if (priority !== undefined &&
            !allowedPriorities.includes(priority)) {
            return res.status(400).json({
                status: 'error',
                message: 'Недопустимый приоритет задачи',
            });
        }

        // Подготавливаем только переданные поля
        const data = {};

        const allowedFields = [
            'title',
            'description',
            'status',
            'priority',
            'dueDate',
            'assignedToId',
        ];

        const hasAllowedField = allowedFields.some(
            field => req.body[field] !== undefined
        );

        if (!hasAllowedField) {
            return res.status(400).json({
                status: 'error',
                message: 'Необходимо указать хотя бы одно допустимое поле для обновления',
            });
        }

        if (title !== undefined) data.title = title.trim();
        if (description !== undefined) data.description = description;
        if (status !== undefined) data.status = status;
        if (priority !== undefined) data.priority = priority;

        if (assignedToId !== undefined) {
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (assignedToId !== null && (typeof assignedToId !== 'string' || !uuidRegex.test(assignedToId))) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Некорректный ID исполнителя',
                });
            }
            if (assignedToId) {
                const employee = await prisma.user.findFirst({
                    where: { id: assignedToId, role: 'EMPLOYEE' },
                    select: { id: true },
                });
                if (!employee) {
                    return res.status(404).json({
                        status: 'error',
                        message: 'Сотрудник не найден',
                    });
                }
            }
            data.assignedToId = assignedToId;
        }

        if (dueDate !== undefined) {
            const parsedDate = dueDate === null ? null : new Date(dueDate);

            if (parsedDate !== null && isNaN(parsedDate.getTime())) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Некорректная дата',
                });
            }

            data.dueDate = parsedDate;
        }

        // Обновляем задачу
        const updatedTask = await prisma.task.update({
            where: { id },
            data,
            include: {
                client: true,
                assignedTo: { select: { id: true, name: true, email: true, position: true } },
            },
        });
        if (status !== undefined && status !== task.status) {
            await recordTaskActivity(id, req.user.userId, 'STATUS_CHANGED', `Статус изменён: ${task.status} → ${status}`);
        }
        if (assignedToId !== undefined && assignedToId !== task.assignedToId) {
            const assignedName = updatedTask.assignedTo?.name;
            await recordTaskActivity(
                id,
                req.user.userId,
                'ASSIGNED',
                assignedName ? `Исполнитель назначен: ${assignedName}` : 'Задача стала свободной',
            );
            if (task.assignedToId) {
                await sendTaskNotification(
                    task.assignedToId,
                    id,
                    'UNASSIGNED',
                    `Задача «${updatedTask.title}» больше не назначена вам`,
                );
            }
            if (assignedToId) {
                await sendTaskNotification(assignedToId, id, 'ASSIGNED', `Вам назначена задача «${updatedTask.title}»`);
            }
        }
        if (dueDate !== undefined) {
            const oldDueDate = task.dueDate?.toISOString().slice(0, 10) || '';
            const newDueDate = dueDate ? new Date(dueDate).toISOString().slice(0, 10) : '';
            if (oldDueDate !== newDueDate) {
                await recordTaskActivity(id, req.user.userId, 'DUE_DATE_CHANGED', newDueDate ? `Срок установлен: ${newDueDate}` : 'Срок выполнения удалён');
            }
        }

        res.status(200).json({
            status: 'success',
            message: 'Задача успешно обновлена',
            task: updatedTask,
        });

    } catch (error) {
        console.error('Update task error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при обновлении задачи',
        });
    }
};

export const deleteTask = async (req, res) => {
    try {
        const { id } = req.params;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!uuidRegex.test(id)) {
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный формат ID задачи',
            });
        }

        // Проверяем существование задачи и права доступа
        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        const task = await prisma.task.findFirst({ where });

        if (!task) {
            return res.status(404).json({
                status: 'error',
                message: 'Задача не найдена',
            });
        }

        // Удаляем задачу
        await prisma.task.delete({
            where: { id },
        });

        res.status(200).json({
            status: 'success',
            message: 'Задача успешно удалена',
        });

    } catch (error) {
        console.error('Delete task error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при удалении задачи',
        });
    }
};
