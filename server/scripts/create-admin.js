import bcrypt from 'bcrypt';
import prisma from '../src/db.js';

async function main() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    const name = process.env.ADMIN_NAME?.trim() || 'Администратор';

    if (!email || !password) {
        throw new Error('Укажите ADMIN_EMAIL и ADMIN_PASSWORD (пароль не короче 8 символов).');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('ADMIN_EMAIL должен быть корректным email-адресом.');
    }
    if (password.length < 8) {
        throw new Error('ADMIN_PASSWORD должен содержать не менее 8 символов.');
    }

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
        await prisma.user.update({
            where: { email },
            data: {
                role: 'ADMIN',
                ...(process.env.ADMIN_NAME?.trim() ? { name } : {}),
            },
        });
        console.log(`Пользователь ${email} назначен администратором. Пароль не изменён.`);
        return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
        data: { name, email, passwordHash, role: 'ADMIN' },
    });
    console.log(`Администратор ${email} создан.`);
}

try {
    await main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
