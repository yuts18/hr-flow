import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import prisma from '../db.js';
import { recordTaskActivity, notifyAdministrators, sendTaskNotification } from '../services/taskActivity.js';

const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
const maxFileSize = 5 * 1024 * 1024;
const allowedTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

async function getAccessibleTask(taskId, user) {
    const task = await prisma.task.findUnique({
        where: { id: taskId },
        select: { id: true, title: true, assignedToId: true },
    });
    if (!task) return { error: 'NOT_FOUND' };
    if (user.role !== 'ADMIN' && task.assignedToId !== user.userId) return { error: 'FORBIDDEN' };
    return { task };
}

export const uploadTaskAttachment = async (req, res) => {
    const { id: taskId } = req.params;
    const { fileName, mimeType, dataBase64 } = req.body;

    if (typeof fileName !== 'string' || !fileName.trim() || !allowedTypes.has(mimeType)) {
        return res.status(400).json({ status: 'error', message: 'Неподдерживаемый тип файла' });
    }
    if (typeof dataBase64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)) {
        return res.status(400).json({ status: 'error', message: 'Некорректный файл' });
    }

    const buffer = Buffer.from(dataBase64, 'base64');
    if (!buffer.length || buffer.length > maxFileSize) {
        return res.status(413).json({ status: 'error', message: 'Максимальный размер файла — 5 МБ' });
    }

    const access = await getAccessibleTask(taskId, req.user);
    if (access.error === 'NOT_FOUND') {
        return res.status(404).json({ status: 'error', message: 'Задача не найдена' });
    }
    if (access.error === 'FORBIDDEN') {
        return res.status(403).json({ status: 'error', message: 'Вложения доступны только исполнителю задачи или ADMIN' });
    }

    const storageKey = `${randomUUID()}.bin`;
    const safeName = path.basename(fileName.trim()).replace(/[\r\n"]/g, '_').slice(0, 180) || 'attachment';
    const filePath = path.join(uploadsDirectory, storageKey);

    try {
        await mkdir(uploadsDirectory, { recursive: true });
        await writeFile(filePath, buffer, { flag: 'wx' });
        const attachment = await prisma.attachment.create({
            data: {
                fileName: safeName,
                storageKey,
                mimeType,
                size: buffer.length,
                taskId,
                uploadedById: req.user.userId,
            },
            include: { uploadedBy: { select: { id: true, name: true } } },
        });
        await recordTaskActivity(taskId, req.user.userId, 'ATTACHMENT_ADDED', `Добавлен файл: ${safeName}`);
        if (access.task.assignedToId && access.task.assignedToId !== req.user.userId) {
            await sendTaskNotification(
                access.task.assignedToId,
                taskId,
                'ATTACHMENT',
                `К задаче «${access.task.title}» добавлен файл`,
            );
        }
        await notifyAdministrators(taskId, req.user.userId, 'ATTACHMENT', `К задаче «${access.task.title}» добавлен файл`);
        res.status(201).json({ status: 'success', attachment });
    } catch (error) {
        await unlink(filePath).catch(() => {});
        console.error('Upload task attachment error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось сохранить файл' });
    }
};

export const downloadTaskAttachment = async (req, res) => {
    try {
        const attachment = await prisma.attachment.findUnique({
            where: { id: req.params.attachmentId },
            include: { task: { select: { id: true, assignedToId: true } } },
        });
        if (!attachment) return res.status(404).json({ status: 'error', message: 'Файл не найден' });
        if (req.user.role !== 'ADMIN' && attachment.task.assignedToId !== req.user.userId) {
            return res.status(403).json({ status: 'error', message: 'Нет доступа к файлу' });
        }

        const filePath = path.join(uploadsDirectory, attachment.storageKey);
        const buffer = await readFile(filePath);
        res.setHeader('Content-Type', attachment.mimeType);
        res.setHeader('Content-Length', buffer.length);
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buffer);
    } catch (error) {
        if (error.code === 'ENOENT') return res.status(404).json({ status: 'error', message: 'Файл отсутствует на сервере' });
        console.error('Download task attachment error:', error);
        res.status(500).json({ status: 'error', message: 'Не удалось скачать файл' });
    }
};
