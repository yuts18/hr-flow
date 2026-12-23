import jwt from 'jsonwebtoken';
import prisma from '../db.js';

const authMiddleware = async (req, res, next) => {
    // Получаем токен из заголовка Authorization
    const authHeader = req.headers.authorization;

    // Проверяем, передан ли токен
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            status: 'error',
            message: 'Требуется авторизация',
        });
    }

    // Извлекаем сам токен
    const token = authHeader.split(' ')[1];

    try {
        // Проверяем подпись и срок действия токена
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: { id: true, role: true, position: true, department: true, startDate: true },
        });
        if (!user) {
            return res.status(401).json({ status: 'error', message: 'Пользователь не найден' });
        }

        // Роль берём из БД, чтобы её изменение применялось сразу, а не после истечения JWT.
        req.user = { ...decoded, ...user, userId: user.id };

        // Передаём управление следующему обработчику
        next();

    } catch (error) {
        return res.status(401).json({
            status: 'error',
            message: 'Недействительный или просроченный токен',
        });
    }
};

export default authMiddleware;
