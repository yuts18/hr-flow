import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import prisma from './db.js';
import authRoutes from './routes/authRoutes.js';
import authMiddleware from './middleware/authMiddleware.js';
import roleMiddleware from './middleware/roleMiddleware.js';
import clientRoutes from './routes/clientRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import userRoutes from './routes/userRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import hrRoutes from './routes/hrRoutes.js';
import headHunterRoutes from './routes/headHunterRoutes.js';
import { anonymizeExpiredCandidates } from './services/candidateRetention.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;


//Middleware
app.use(cors());
app.use(express.json({ limit: '8mb' }));
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/users', userRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/headhunter', headHunterRoutes);
// Проверка работоспосбоности сервера
app.get('/api/health',(req, res)=>{
    res.status(200).json({
        status: 'success',
        message: 'CRM API is running',
    });
});
app.get('/api/db-test', async (req, res) => {
    try {
        const users = await prisma.user.count();

        res.json({
            status: 'success',
            userCount: users,
        });
    } catch (error) {
        console.error('Database error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Database connection failed',
        });
    }
});

app.get('/api/protected', authMiddleware, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: {
                id: req.user.userId,
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                position: true,
                department: true,
                startDate: true,
            },
        });

        if (!user) {
            return res.status(401).json({
                status: 'error',
                message: 'Пользователь не найден',
            });
        }

        res.status(200).json({
            status: 'success',
            message: 'Доступ разрешён',
            user,
        });
    } catch (error) {
        console.error('Protected route error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка проверки авторизации',
        });
    }
});

// Маршрут доступен только администраторам
app.get(
    '/api/admin',
    authMiddleware,
    roleMiddleware('ADMIN'),
    (req, res) => {
        res.status(200).json({
            status: 'success',
            message: 'Доступ администратора разрешён',
            user: req.user,
        });
    }
);
// Запуск сервера
app.listen(PORT,()=>{
    console.log(`CRM server started on port ${PORT}`);
});

anonymizeExpiredCandidates().catch((error) => console.error('Candidate retention startup job error:', error));
const retentionTimer = setInterval(() => {
    anonymizeExpiredCandidates().catch((error) => console.error('Candidate retention job error:', error));
}, 24 * 60 * 60 * 1000);
retentionTimer.unref();
