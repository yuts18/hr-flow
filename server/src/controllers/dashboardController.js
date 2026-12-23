import prisma from '../db.js';

export const getDashboardStats = async (req, res) => {
    try {
        const taskWhere = req.user.role === 'ADMIN'
            ? {}
            : {
                OR: [
                    { assignedToId: req.user.userId },
                    { assignedToId: null },
                ],
            };
        const clientWhere = req.user.role === 'ADMIN'
            ? {}
            : { assignedToId: req.user.userId };

        const [totalTasks, totalClients, inProgressTasks, completedTasks] = await Promise.all([
            prisma.task.count({ where: taskWhere }),
            prisma.client.count({ where: clientWhere }),
            prisma.task.count({ where: { ...taskWhere, status: 'IN_PROGRESS' } }),
            prisma.task.count({ where: { ...taskWhere, status: 'DONE' } }),
        ]);

        res.json({
            status: 'success',
            stats: { totalTasks, totalClients, inProgressTasks, completedTasks },
        });
    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось загрузить статистику' });
    }
};
