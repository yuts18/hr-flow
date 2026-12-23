import prisma from '../db.js';
import { recordTaskActivity, sendTaskNotification, notifyAdministrators } from '../services/taskActivity.js';

const commentInclude = {
    author: {
        select: { id: true, name: true, role: true, position: true },
    },
};

export const createTaskComment = async (req, res) => {
    const { id: taskId } = req.params;
    const { content } = req.body;

    if (typeof content !== 'string' || !content.trim()) {
        return res.status(400).json({
            status: 'error',
            message: 'Комментарий не может быть пустым',
        });
    }

    if (content.trim().length > 3000) {
        return res.status(400).json({
            status: 'error',
            message: 'Комментарий не должен превышать 3000 символов',
        });
    }

    try {
        const task = await prisma.task.findUnique({
            where: { id: taskId },
            select: { id: true, assignedToId: true },
        });

        if (!task) {
            return res.status(404).json({
                status: 'error',
                message: 'Задача не найдена',
            });
        }

        if (req.user.role !== 'ADMIN' && task.assignedToId !== req.user.userId) {
            return res.status(403).json({
                status: 'error',
                message: 'Оставлять комментарии может только исполнитель этой задачи или ADMIN',
            });
        }

        const comment = await prisma.comment.create({
            data: {
                content: content.trim(),
                taskId,
                authorId: req.user.userId,
            },
            include: commentInclude,
        });
        await recordTaskActivity(taskId, req.user.userId, 'COMMENTED', `Комментарий добавлен: ${content.trim().slice(0, 120)}`);
        const assignedUser = await prisma.task.findUnique({
            where: { id: taskId },
            select: { assignedToId: true, title: true },
        });
        if (assignedUser?.assignedToId && assignedUser.assignedToId !== req.user.userId) {
            await sendTaskNotification(
                assignedUser.assignedToId,
                taskId,
                'COMMENT',
                `Новый комментарий к задаче «${assignedUser.title}»`,
            );
        }
        await notifyAdministrators(taskId, req.user.userId, 'COMMENT', `Новый комментарий к задаче`);

        res.status(201).json({
            status: 'success',
            message: 'Комментарий добавлен',
            comment,
        });
    } catch (error) {
        console.error('Create task comment error:', error);
        res.status(500).json({
            status: 'error',
            message: 'Не удалось добавить комментарий',
        });
    }
};
