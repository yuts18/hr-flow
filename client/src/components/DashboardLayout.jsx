import './DashboardLayout.css';
function DashboardLayout({ user, onLogout }) {
    return (
        <div className="dashboard">

            <aside className="sidebar">
                <h2 className="logo">CRM SYSTEM</h2>

                <nav>
                    <a href="#dashboard">Главная</a>
                    <a href="#clients">Клиенты</a>
                    <a href="#tasks">Задачи</a>
                </nav>

                <div className="sidebar-footer">
                    <p>{user.name}</p>
                    <p>{user.role}</p>

                    <button onClick={onLogout}>
                        Выйти
                    </button>
                </div>
            </aside>

            <main className="main-content">
                <header className="topbar">
                    <h1>Панель управления</h1>
                    <span>{user.email}</span>
                </header>

                <section className="page-content">
                    <h2>Добро пожаловать, {user.name}!</h2>
                    <p>Вы вошли в CRM-систему.</p>
                </section>
            </main>

        </div>
    );
}

export default DashboardLayout;
