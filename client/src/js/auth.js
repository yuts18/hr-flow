
import apiRequest from './api.js';

// Вход пользователя
export async function login(email, password) {
    const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
            email,
            password,
        }),
    });

    localStorage.setItem('token', data.token);

    return data.user;
}

// Получение текущего пользователя
export async function getCurrentUser() {
    const data = await apiRequest('/protected');

    return data.user;
}

// Выход пользователя
export function logout() {
    localStorage.removeItem('token');
}
