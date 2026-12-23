
import api from './axios';

export const login = async (email, password) => {
    const response = await api.post('/auth/login', {
        email,
        password,
    });

    return response.data;
};

export const getCurrentUser = async () => {
    const response = await api.get('/protected');

    return response.data.user;
};