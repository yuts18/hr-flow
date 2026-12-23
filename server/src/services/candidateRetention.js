import prisma from '../db.js';

export async function anonymizeExpiredCandidates({ force = false } = {}) {
    const settings = await prisma.hrSettings.findUnique({ where: { id: 'default' } });
    if (!settings || (!force && !settings.autoAnonymize)) {
        return { anonymized: 0 };
    }

    const expired = await prisma.candidate.findMany({
        where: {
            stage: 'REJECTED',
            anonymizedAt: null,
            retentionAt: { lte: new Date() },
        },
        select: { id: true, hhResumeId: true },
    });

    for (const candidate of expired) {
        const now = new Date();
        const interviews = await prisma.interview.findMany({
            where: { candidateId: candidate.id },
            select: { id: true },
        });
        const interviewIds = interviews.map((interview) => interview.id);
        const operations = [
            prisma.candidate.update({
                where: { id: candidate.id },
                data: {
                    firstName: 'Анонимизировано',
                    lastName: `Профиль ${candidate.id.slice(0, 8)}`,
                    email: null,
                    phone: null,
                    position: 'Удалено по сроку хранения',
                    notes: null,
                    source: 'ANONYMIZED',
                    vacancyId: null,
                    archivedAt: now,
                    anonymizedAt: now,
                },
            }),
            prisma.hHApplication.updateMany({
                where: { candidateId: candidate.id },
                data: { hhResumeId: null, hhUrl: null },
            }),
            prisma.hrActivity.updateMany({
                where: { entityType: 'CANDIDATE', entityId: candidate.id },
                data: { summary: 'Действие в профиле обезличенного кандидата' },
            }),
            prisma.hrActivity.create({
                data: {
                    entityType: 'CANDIDATE',
                    entityId: candidate.id,
                    action: 'ANONYMIZED',
                    summary: 'Персональные данные обезличены по политике хранения',
                    actorId: null,
                },
            }),
        ];
        if (interviewIds.length) {
            operations.push(
                prisma.interview.updateMany({
                    where: { id: { in: interviewIds } },
                    data: {
                        title: 'Собеседование (профиль кандидата обезличен)',
                        feedback: null,
                    },
                }),
                prisma.hrActivity.updateMany({
                    where: { entityType: 'INTERVIEW', entityId: { in: interviewIds } },
                    data: { summary: 'Собеседование с обезличенным кандидатом' },
                }),
                prisma.notification.updateMany({
                    where: { resourceType: 'INTERVIEW', resourceId: { in: interviewIds } },
                    data: { message: 'Собеседование с обезличенным кандидатом' },
                }),
            );
        }
        await prisma.$transaction(operations);
    }
    return { anonymized: expired.length };
}
