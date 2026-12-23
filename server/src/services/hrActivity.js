import prisma from '../db.js';

export async function logHrActivity(actorId, entityType, entityId, action, summary) {
    try {
        await prisma.hrActivity.create({
            data: { actorId, entityType, entityId, action, summary },
        });
    } catch (error) {
        console.error('HR activity log error:', error);
    }
}

export async function notifyHrUser(userId, type, message, resourceType, resourceId) {
    if (!userId) return;
    try {
        await prisma.notification.create({
            data: {
                userId,
                type,
                message,
                resourceType,
                resourceId,
            },
        });
    } catch (error) {
        console.error('HR notification error:', error);
    }
}

export async function notifyHrAdmins(actorId, type, message, resourceType, resourceId) {
    try {
        const admins = await prisma.user.findMany({
            where: { role: { in: ['ADMIN', 'HR_MANAGER'] }, id: { not: actorId } },
            select: { id: true },
        });
        await Promise.all(admins.map((admin) => notifyHrUser(
            admin.id,
            type,
            message,
            resourceType,
            resourceId,
        )));
    } catch (error) {
        console.error('HR admin notification error:', error);
    }
}
