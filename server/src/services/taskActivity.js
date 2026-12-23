import prisma from '../db.js';

export async function recordTaskActivity(taskId, actorId, action, message) {
    try {
        await prisma.activityLog.create({
            data: { taskId, actorId, action, message },
        });
    } catch (error) {
        console.error('Task activity log error:', error);
    }
}

export async function sendTaskNotification(userId, taskId, type, message) {
    if (!userId) return;
    try {
        await prisma.notification.upsert({
            where: {
                userId_taskId_type: { userId, taskId, type },
            },
            create: { userId, taskId, type, message },
            update: { message, readAt: null },
        });
    } catch (error) {
        console.error('Task notification error:', error);
    }
}

export async function notifyAdministrators(taskId, actorId, type, message) {
    try {
        const admins = await prisma.user.findMany({
            where: { role: 'ADMIN', id: { not: actorId } },
            select: { id: true },
        });
        await Promise.all(admins.map((admin) => sendTaskNotification(admin.id, taskId, type, message)));
    } catch (error) {
        console.error('Admin notification error:', error);
    }
}
