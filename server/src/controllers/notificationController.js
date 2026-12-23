import prisma from '../db.js';

export const getNotifications = async (req, res) => {
    try {
        const [notifications, unreadCount] = await Promise.all([
            prisma.notification.findMany({
                where: { userId: req.user.userId, taskId: null },
                include: {
                    task: { select: { id: true, title: true, status: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
            prisma.notification.count({ where: { userId: req.user.userId, taskId: null, readAt: null } }),
        ]);
        res.json({
            status: 'success',
            unreadCount,
            notifications,
        });
    } catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить уведомления' });
    }
};

export const markNotificationRead = async (req, res) => {
    try {
        const result = await prisma.notification.updateMany({
            where: { id: req.params.id, userId: req.user.userId, taskId: null },
            data: { readAt: new Date() },
        });
        if (!result.count) {
            return res.status(404).json({ status: 'error', message: 'Уведомление не найдено' });
        }
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Mark notification read error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить уведомление' });
    }
};

export const markAllNotificationsRead = async (req, res) => {
    try {
        await prisma.notification.updateMany({
            where: { userId: req.user.userId, taskId: null, readAt: null },
            data: { readAt: new Date() },
        });
        res.json({ status: 'success' });
    } catch (error) {
        console.error('Mark all notifications read error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось обновить уведомления' });
    }
};
