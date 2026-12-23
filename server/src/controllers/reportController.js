import prisma from '../db.js';

export const getReports = async (req, res) => {
    try {
        const taskWhere = req.user.role === 'ADMIN'
            ? {}
            : { assignedToId: req.user.userId };
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const endOfWeek = new Date(now.getTime() + 7 * 86400000);
        endOfWeek.setHours(23, 59, 59, 999);
        const [total, todo, inProgress, done, overdue, dueSoon, tasks, employees] = await Promise.all([
            prisma.task.count({ where: taskWhere }),
            prisma.task.count({ where: { ...taskWhere, status: 'TODO' } }),
            prisma.task.count({ where: { ...taskWhere, status: 'IN_PROGRESS' } }),
            prisma.task.count({ where: { ...taskWhere, status: 'DONE' } }),
            prisma.task.count({
                where: { ...taskWhere, status: { not: 'DONE' }, dueDate: { lt: now } },
            }),
            prisma.task.count({
                where: { ...taskWhere, status: { not: 'DONE' }, dueDate: { gte: now, lte: endOfWeek } },
            }),
            prisma.task.findMany({
                where: taskWhere,
                select: {
                    status: true,
                    assignedToId: true,
                    assignedTo: { select: { id: true, name: true, position: true } },
                },
            }),
            prisma.user.findMany({
                where: req.user.role === 'ADMIN'
                    ? { role: 'EMPLOYEE' }
                    : { id: req.user.userId },
                select: { id: true, name: true, position: true },
            }),
        ]);

        const employeeMap = new Map(employees.map((employee) => [employee.id, {
            ...employee,
            total: 0,
            inProgress: 0,
            done: 0,
        }]));
        for (const task of tasks) {
            if (!task.assignedTo) continue;
            const current = employeeMap.get(task.assignedToId) || {
                id: task.assignedTo.id,
                name: task.assignedTo.name,
                position: task.assignedTo.position,
                total: 0,
                inProgress: 0,
                done: 0,
            };
            current.total += 1;
            if (task.status === 'IN_PROGRESS') current.inProgress += 1;
            if (task.status === 'DONE') current.done += 1;
            employeeMap.set(task.assignedToId, current);
        }

        res.json({
            status: 'success',
            report: {
                totals: { total, todo, inProgress, done, overdue, dueSoon },
                employees: [...employeeMap.values()].sort((a, b) => b.total - a.total),
            },
        });
    } catch (error) {
        console.error('Get reports error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось сформировать отчёт' });
    }
};
