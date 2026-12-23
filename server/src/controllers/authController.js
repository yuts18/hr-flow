import prisma from '../db.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

export const registerUser = async (req, res) => {
    try {
        const { name, email, password, position } = req.body;

        // Проверяем, что все поля заполнены
        if (!name || !email || !password) {
            return res.status(400).json({
                status: 'error',
                message: 'Все поля обязательны',
            });
        }

        // Проверяем минимальную длину пароля
        if (password.length < 8) {
            return res.status(400).json({
                status: 'error',
                message: 'Пароль должен содержать минимум 8 символов',
            });
        }

        const existingUser = await prisma.user.findUnique({
            where: {
                email: email,
            },
        });

        if (existingUser) {
            return res.status(409).json({
            status: 'error',
            message: 'Пользователь с таким email уже существует',
        });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        

        if (position !== undefined && (typeof position !== 'string' || !position.trim())) {
            return res.status(400).json({
                status: 'error',
                message: 'Должность должна быть непустой строкой',
            });
        }

        const newUser = await prisma.user.create({
            data: {
            name,
            email,
            passwordHash,
            ...(position && { position: position.trim() }),
        },
        });

        res.status(201).json({
        status: 'success',
        message: 'Пользователь успешно зарегистрирован',
        user: {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
            role: newUser.role,
            position: newUser.position,
            department: newUser.department,
            startDate: newUser.startDate,
        },
        });

    } catch (error) {
        console.error('Registration error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка сервера',
        });
    }
};

export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Проверяем обязательные поля
        if (!email || !password) {
            return res.status(400).json({
                status: 'error',
                message: 'Email и пароль обязательны',
            });
        }

        // Ищем пользователя по email
        const user = await prisma.user.findUnique({
            where: {
                email,
            },
        });

        // Проверяем, существует ли пользователь
        if (!user) {
            return res.status(401).json({
                status: 'error',
                message: 'Неверный email или пароль',
            });
        }

        // Сравниваем введённый пароль с хешем из БД
        const isPasswordValid = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                status: 'error',
                message: 'Неверный email или пароль',
            });
        }
        const token = jwt.sign(
            {
                userId: user.id,
                role: user.role,
                position: user.position,
                department: user.department,
                startDate: user.startDate,
            },
            process.env.JWT_SECRET,
            {
                expiresIn: '1h',
            }
        );
        // Временный успешный ответ
        res.status(200).json({
            status: 'success',
            message: 'Авторизация прошла успешно',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                position: user.position,
                department: user.department,
                startDate: user.startDate,
            },
        });

    } catch (error) {
        console.error('Login error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка сервера',
        });
    }
};
