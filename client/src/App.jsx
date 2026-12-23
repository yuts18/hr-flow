
import { useEffect, useState } from 'react';
import Login from './components/Login';
import { getCurrentUser } from './api/auth';
import DashboardLayout from './components/DashboardLayout';

function App() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const checkAuth = async () => {
            const token = localStorage.getItem('token');

            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const currentUser = await getCurrentUser();
                setUser(currentUser);
            } catch (error) {
                console.error('Ошибка проверки авторизации:', error);
                localStorage.removeItem('token');
            } finally {
                setLoading(false);
            }
        };

        checkAuth();
    }, []);

    const handleLogin = (userData) => {
        setUser(userData);
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        setUser(null);
    };

    if (loading) {
        return <p>Проверка авторизации...</p>;
    }

    if (!user) {
        return <Login onLogin={handleLogin} />;
    }

    return (
    <DashboardLayout
        user={user}
        onLogout={handleLogout}
    />
);
}

export default App;
