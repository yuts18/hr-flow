import prisma from '../db.js';

export const createClient = async (req, res) => {
    try {
        const { name, company, email, phone, description } = req.body;

        // Проверяем обязательное поле
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({
                status: 'error',
                message: 'Имя клиента обязательно и должно быть строкой',
            });
        }

        // Проверяем формат email, если он передан
        if (
            email !== undefined &&
            email !== null &&
            email !== '' &&
            (
                typeof email !== 'string' ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            )
      ) {  
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный формат email',
            });
        }

        if (company !== undefined && company !== null && typeof company !== 'string') {
            return res.status(400).json({
                status: 'error',
                message: 'Название компании должно быть строкой',
            });
        }

        if (phone !== undefined && phone !== null && typeof phone !== 'string') {
            return res.status(400).json({
                status: 'error',
                message: 'Номер телефона должен быть строкой',
            });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Описание должно быть строкой',
            });
        }

        // Создаём клиента в базе данных
        const newClient = await prisma.client.create({
            data: {
                name: name.trim(),
                company,
                email,
                phone,
                description,
                assignedToId: req.user.userId,
            },
        });

        res.status(201).json({
            status: 'success',
            message: 'Клиент успешно создан',
            client: newClient,
        });

    } catch (error) {
        console.error('Create client error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при создании клиента',
        });
    }
};

export const getClients = async (req, res) => {
    try {
        // Формируем условие фильтрации
        const where = req.user.role === 'ADMIN'
            ? {}
            : { assignedToId: req.user.userId };

        // Получаем клиентов с учётом роли пользователя
        const clients = await prisma.client.findMany({
            where,
        });

        res.status(200).json({
            status: 'success',
            clients,
        });

    } catch (error) {
        console.error('Get clients error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при получении клиентов',
        });
    }
};

export const getClientById = async (req, res) => {
    try {
        const { id } = req.params;

        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        const client = await prisma.client.findFirst({
            where,
        });

        if (!client) {
            return res.status(404).json({
                status: 'error',
                message: 'Клиент не найден',
            });
        }

        res.status(200).json({
            status: 'success',
            client,
        });

    } catch (error) {
        console.error('Get client error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при получении клиента',
        });
    }
};
export const updateClient = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, company, email, phone, description } = req.body;

        if (
            email !== undefined &&
            email !== null &&
            email !== '' &&
            (
                typeof email !== 'string' ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            )
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Некорректный формат email',
            });
        }

        if (
            company !== undefined &&
            company !== null &&
            typeof company !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Название компании должно быть строкой',
            });
        }
        
        if (
            phone !== undefined &&
            phone !== null &&
            typeof phone !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Номер телефона должен быть строкой',
            });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== 'string'
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Описание должно быть строкой',
            });
        }

        // Проверяем существование клиента и права доступа
        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        const existingClient = await prisma.client.findFirst({
            where,
        });

        if (!existingClient) {
            return res.status(404).json({
                status: 'error',
                message: 'Клиент не найден',
            });
        }

        // Проверяем имя, если оно передано
       if (
            name !== undefined &&
            (typeof name !== 'string' || !name.trim())
        ) {
            return res.status(400).json({
                status: 'error',
                message: 'Имя клиента должно быть непустой строкой',
            });
        }

        const updatedClient = await prisma.client.update({
            where: { id },
            data: {
                ...(name !== undefined && { name: name.trim() }),
                ...(company !== undefined && { company }),
                ...(email !== undefined && { email }),
                ...(phone !== undefined && { phone }),
                ...(description !== undefined && { description }),
            },
        });

        res.status(200).json({
            status: 'success',
            message: 'Данные клиента обновлены',
            client: updatedClient,
        });

    } catch (error) {
        console.error('Update client error:', error);

        res.status(500).json({
            status: 'error',
            message: 'Ошибка при обновлении клиента',
        });
    }
};

export const deleteClient = async (req, res) => {
    try {
        const { id } = req.params;

        // Определяем, какие записи пользователь может удалять
        const where = req.user.role === 'ADMIN'
            ? { id }
            : {
                id,
                assignedToId: req.user.userId,
            };

        // Проверяем существование клиента и права доступа
        const existingClient = await prisma.client.findFirst({
            where,
        });

        if (!existingClient) {
            return res.status(404).json({
                status: 'error',
                message: 'Клиент не найден',
            });
        }

        // Удаляем клиента
        await prisma.client.delete({
            where: { id },
        });

        res.status(200).json({
            status: 'success',
            message: 'Клиент успешно удалён',
        });

    } catch (error) {
        console.error('Delete client error:', error);
        if (error.code === 'P2003') {
            return res.status(409).json({
                status: 'error',
                message: 'Нельзя удалить клиента, пока с ним связаны задачи',
            });
        }
        
        res.status(500).json({
            status: 'error',
            message: 'Ошибка при удалении клиента',
        });
    }
};