import './css/style.css';
import { login, getCurrentUser, logout } from './js/auth.js';
import apiRequest, { apiDownload } from './js/api.js';

const app = document.querySelector('#app');
const positionOptions = [
    'Аналитик',
    'Тестировщик',
    'Разработчик',
    'Руководитель',
    'Дизайнер',
    'DevOps-инженер',
    'Сотрудник',
];
const roleName = (role) => ({
    ADMIN: 'Администратор',
    HR_MANAGER: 'HR-менеджер',
    RECRUITER: 'Рекрутер',
    DEPARTMENT_MANAGER: 'Руководитель отдела',
    EMPLOYEE: 'Сотрудник',
}[role] || role);
const statusName = (status) => ({
    TODO: 'Ожидает',
    IN_PROGRESS: 'В работе',
    DONE: 'Выполнена',
}[status] || status);
const priorityName = (priority) => ({
    LOW: 'Низкий',
    MEDIUM: 'Средний',
    HIGH: 'Высокий',
}[priority] || priority);
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
}[char]));
const dateValue = (value) => {
    if (!value) return 'Не указан';
    const isoDate = String(value).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
        const [year, month, day] = isoDate.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString('ru-RU');
    }
    return new Date(value).toLocaleDateString('ru-RU');
};
const datetimeLocalValue = (value) => {
    if (!value) return '';
    const date = new Date(value);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
};
const candidateStageName = (stage) => ({
    NEW: 'Новый',
    SCREENING: 'Скрининг',
    INTERVIEW: 'Собеседование',
    OFFER: 'Оффер',
    HIRED: 'Нанят',
    REJECTED: 'Отказ',
}[stage] || stage);
const vacancyStatusName = (status) => ({
    OPEN: 'Открыта',
    PAUSED: 'Приостановлена',
    CLOSED: 'Закрыта',
}[status] || status);
const timeOffTypeName = (type) => ({
    VACATION: 'Отпуск',
    SICK: 'Больничный',
    PERSONAL: 'Личный день',
}[type] || type);
const timeOffStatusName = (status) => ({
    PENDING: 'На рассмотрении',
    APPROVED: 'Одобрено',
    REJECTED: 'Отклонено',
}[status] || status);
let currentUser;
let currentPage = new URLSearchParams(window.location.search).get('page') || 'overview';

function renderLogin() {
    app.innerHTML = `
        <div class="login-card">
            <h1>HR Flow</h1>
            <h2>Портал команды</h2>
            <form id="loginForm">
                <input type="email" id="email" placeholder="Электронная почта" required>
                <input type="password" id="password" placeholder="Пароль" required>
                <button type="submit">Войти</button>
            </form>
            <p id="message" role="alert"></p>
        </div>`;
    document.querySelector('#loginForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const message = document.querySelector('#message');
        try {
            currentUser = await login(
                document.querySelector('#email').value,
                document.querySelector('#password').value,
            );
            renderDashboard();
        } catch (error) {
            message.textContent = error.message;
            message.style.color = 'red';
        }
    });
}

function renderDashboard() {
    const canRecruit = ['ADMIN', 'HR_MANAGER', 'RECRUITER'].includes(currentUser.role);
    const canManageTeam = ['ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'].includes(currentUser.role);
    const canManageSettings = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
    const hrPages = [
        ...(canRecruit ? [['candidates', 'Кандидаты'], ['vacancies', 'Вакансии'], ['interviews', 'Собеседования'], ['headhunter', 'HeadHunter']] : []),
        ...(canManageTeam ? [['employees', 'Сотрудники']] : []),
        ['onboarding', 'Адаптация'],
        ['calendar', 'Календарь'],
        ...(canManageSettings ? [['privacy', 'Данные и доступ']] : []),
    ];
    const hrNavigation = hrPages
        .map(([page, label]) => `<button class="menu-item ${currentPage === page ? 'active' : ''}" data-page="${page}">${label}</button>`)
        .join('');
    app.innerHTML = `
        <div class="dashboard">
            <aside class="sidebar">
                <h2 class="sidebar-logo">
                    <span class="brand-mark">✳</span>
                    <span class="brand-copy">HR Flow<small>People · Culture</small></span>
                </h2>
                <nav class="sidebar-menu">
                    <button class="menu-item ${currentPage === 'overview' ? 'active' : ''}" data-page="overview">Обзор</button>
                    <button class="menu-item ${currentPage === 'account' ? 'active' : ''}" data-page="account">Личный кабинет</button>
                    ${hrNavigation}
                    <button class="menu-item ${currentPage === 'time-off' ? 'active' : ''}" data-page="time-off">Отпуска</button>
                    <button class="menu-item ${currentPage === 'notifications' ? 'active' : ''}" data-page="notifications">Уведомления <span id="notificationBadge" class="notification-badge" hidden></span></button>
                    <button class="menu-item ${currentPage === 'reports' ? 'active' : ''}" data-page="reports">Отчёты</button>
                </nav>
                <div class="sidebar-user">
                    <span class="sidebar-user-avatar">${escapeHtml(currentUser.name.trim().charAt(0).toUpperCase())}</span>
                    <span class="sidebar-user-copy">
                        <strong>${escapeHtml(currentUser.name)}</strong>
                        <small>${escapeHtml(roleName(currentUser.role))}${currentUser.role === 'EMPLOYEE' ? ` · ${escapeHtml(currentUser.position || 'Сотрудник')}` : ''}</small>
                    </span>
                </div>
            </aside>
            <div class="main-content">
                <header class="topbar">
                    <h2>HR Workspace</h2>
                    <div class="user-info">
                        <span class="topbar-user-avatar">${escapeHtml(currentUser.name.trim().charAt(0).toUpperCase())}</span>
                        <span class="topbar-user-copy"><strong>${escapeHtml(currentUser.name)}</strong><small>${escapeHtml(currentUser.email)}</small></span>
                        <button id="logoutButton">Выйти</button>
                    </div>
                </header>
                <main class="content" id="pageContent"></main>
            </div>
        </div>`;

    document.querySelector('#logoutButton').addEventListener('click', () => {
        logout();
        currentUser = null;
        renderLogin();
    });
    document.querySelectorAll('.menu-item').forEach((button) => {
        button.addEventListener('click', () => {
            currentPage = button.dataset.page;
            document.querySelectorAll('.menu-item').forEach((item) => item.classList.remove('active'));
            button.classList.add('active');
            showPage();
        });
    });
    showPage();
    refreshNotificationBadge();
}

function showPage() {
    const content = document.querySelector('#pageContent');
    if (currentPage === 'account') return loadPersonalAccount(content);
    if (currentPage === 'candidates') return loadCandidates(content);
    if (currentPage === 'vacancies') return loadVacancies(content);
    if (currentPage === 'interviews') return loadInterviews(content);
    if (currentPage === 'headhunter') return loadHeadHunter(content);
    if (currentPage === 'time-off') return loadTimeOff(content);
    if (currentPage === 'employees') return loadEmployees(content);
    if (currentPage === 'calendar') return loadHrCalendar(content);
    if (currentPage === 'onboarding') return loadOnboarding(content);
    if (currentPage === 'privacy') return loadPrivacySettings(content);
    if (currentPage === 'notifications') return loadNotifications(content);
    if (currentPage === 'reports') return loadReports(content);
    return loadOverview(content);
}

async function loadOverview(content) {
    content.innerHTML = `
        <div class="page-heading">
            <div><p class="eyebrow">PEOPLE OPERATIONS</p><h1>HR Overview</h1><p class="overview-greeting">Добро пожаловать, ${escapeHtml(currentUser.name)}</p></div>
            <span class="overview-date">${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </div>
        <div class="dashboard-cards overview-kpis" id="hrKpis"><p>Загрузка HR-обзора...</p></div>
        <div class="hr-dashboard-grid" id="hrDashboardPanels"></div>`;
    try {
        const isAdmin = ['ADMIN', 'HR_MANAGER', 'RECRUITER'].includes(currentUser.role);
        const isHrManager = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
        const isDepartmentManager = currentUser.role === 'DEPARTMENT_MANAGER';
        const [dashboardData, reportData, timeOffData, interviewData, employeeData] = await Promise.all([
            apiRequest('/hr/dashboard'),
            apiRequest('/hr/reports'),
            apiRequest('/hr/time-off'),
            isAdmin ? apiRequest('/hr/interviews') : Promise.resolve({ interviews: [] }),
            isAdmin ? apiRequest('/users') : Promise.resolve({ employees: [] }),
        ]);
        const dashboard = dashboardData.dashboard;
        const report = reportData.report;
        const requests = timeOffData.requests;
        const interviews = interviewData.interviews
            .filter((interview) => interview.status === 'PLANNED')
            .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
            .slice(0, 4);
        const pendingRequests = requests.filter((request) => request.status === 'PENDING').slice(0, 4);
        const approvedRequests = requests.filter((request) => request.status === 'APPROVED');
        const candidatesTotal = Object.values(report.candidates).reduce((sum, count) => sum + count, 0);
        const vacancyTotal = Object.values(report.vacancies).reduce((sum, count) => sum + count, 0);
        const candidateStages = [
            ['NEW', 'Новые'],
            ['SCREENING', 'Скрининг'],
            ['INTERVIEW', 'Собеседование'],
            ['OFFER', 'Оффер'],
            ['HIRED', 'Наняты'],
        ];
        const maxStage = Math.max(1, ...candidateStages.map(([stage]) => report.candidates[stage] || 0));
        document.querySelector('#hrKpis').innerHTML = isAdmin ? (isHrManager ? `
            <article class="dashboard-card stat-card overview-stat"><span>Сотрудники</span><strong>${dashboard.employeeCount}</strong><small>В команде</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Открытые вакансии</span><strong>${dashboard.openVacancies}</strong><small>${vacancyTotal} всего в системе</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Кандидаты</span><strong>${dashboard.activeCandidates}</strong><small>${candidatesTotal} в воронке найма</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Ожидают решения</span><strong>${dashboard.pendingTimeOff}</strong><small>Заявки на отсутствие</small></article>` : `
            <article class="dashboard-card stat-card overview-stat"><span>Открытые вакансии</span><strong>${dashboard.openVacancies}</strong><small>${vacancyTotal} всего в системе</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Кандидаты</span><strong>${dashboard.activeCandidates}</strong><small>${candidatesTotal} в воронке найма</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Собеседования</span><strong>${dashboard.upcomingInterviews}</strong><small>Ближайшие 14 дней</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Мои заявки на отпуск</span><strong>${dashboard.pendingTimeOff}</strong><small>Ожидают решения</small></article>`) : `
            <article class="dashboard-card stat-card overview-stat"><span>Мой отдел</span><strong class="hr-stat-label">${escapeHtml(currentUser.department || 'Команда')}</strong><small>${escapeHtml(currentUser.position || 'Сотрудник')}</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Заявки на отпуск</span><strong>${requests.length}</strong><small>${dashboard.pendingTimeOff} ожидают решения</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Одобрено</span><strong>${approvedRequests.length}</strong><small>Заявки на отсутствие</small></article>
            <article class="dashboard-card stat-card overview-stat"><span>Профиль</span><strong class="hr-stat-label">Активен</strong><small>${escapeHtml(currentUser.position || 'Сотрудник')}</small></article>`;

        document.querySelector('#hrDashboardPanels').innerHTML = isAdmin ? `
            <section class="dashboard-card hr-panel hiring-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">RECRUITMENT</p><h2>Воронка кандидатов</h2></div><button class="text-action" data-go="candidates">Открыть воронку →</button></div>
                <div class="hiring-funnel">
                    ${candidateStages.map(([stage, label]) => `
                        <div class="funnel-row"><span>${label}</span><div class="funnel-track"><i style="width:${Math.max(4, (report.candidates[stage] || 0) / maxStage * 100)}%"></i></div><strong>${report.candidates[stage] || 0}</strong></div>`).join('')}
                </div>
                <div class="funnel-footer"><span>Открытых вакансий</span><strong>${dashboard.openVacancies}</strong><span>·</span><span>Активных кандидатов</span><strong>${dashboard.activeCandidates}</strong></div>
            </section>
            <section class="dashboard-card hr-panel interview-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">КАЛЕНДАРЬ</p><h2>Ближайшие собеседования</h2></div><button class="text-action" data-go="interviews">Все встречи →</button></div>
                <div class="hr-list">
                    ${interviews.map((interview) => `
                        <div class="hr-list-row"><span class="calendar-date"><strong>${new Date(interview.scheduledAt).toLocaleDateString('ru-RU', { day: '2-digit' })}</strong><small>${new Date(interview.scheduledAt).toLocaleDateString('ru-RU', { month: 'short' })}</small></span><div><strong>${escapeHtml(interview.candidate.firstName)} ${escapeHtml(interview.candidate.lastName)}</strong><small>${escapeHtml(interview.title)} · ${new Date(interview.scheduledAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</small></div><span class="hr-kind-badge">${interview.type === 'TECHNICAL' ? 'Техническое' : interview.type === 'FINAL' ? 'Финальное' : 'Первичное'}</span></div>`).join('') || '<p class="no-comments">Запланированных собеседований нет.</p>'}
                </div>
            </section>
            <section class="dashboard-card hr-panel team-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">PEOPLE</p><h2>Команда</h2></div><button class="text-action" data-go="employees">Каталог →</button></div>
                <div class="hr-list">
                    ${employeeData.employees.slice(0, 5).map((employee) => `
                        <div class="hr-list-row"><span class="workload-avatar">${escapeHtml(employee.name.trim().charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(employee.name)}</strong><small>${escapeHtml(employee.position || 'Сотрудник')} · ${escapeHtml(employee.department || 'Без отдела')}</small></div><span class="employee-since">${employee.startDate ? new Date(employee.startDate).toLocaleDateString('ru-RU') : ''}</span></div>`).join('') || '<p class="no-comments">В каталоге пока нет сотрудников.</p>'}
                </div>
            </section>
            <section class="dashboard-card hr-panel timeoff-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">${isHrManager ? 'ОЖИДАЮТ РЕШЕНИЯ' : 'МОИ ЗАЯВКИ'}</p><h2>${isHrManager ? 'Заявки на отпуск' : 'Мои заявки на отпуск'}</h2></div><button class="text-action" data-go="time-off">Все заявки →</button></div>
                <div class="hr-list">
                    ${pendingRequests.map((request) => `
                        <div class="hr-list-row"><span class="leave-type-icon">${request.type === 'SICK' ? '+' : request.type === 'PERSONAL' ? '◦' : '☼'}</span><div><strong>${escapeHtml(request.user.name)}</strong><small>${request.type === 'SICK' ? 'Больничный' : request.type === 'PERSONAL' ? 'Личный день' : 'Отпуск'} · ${dateValue(request.startDate)} — ${dateValue(request.endDate)}</small></div><span class="pending-chip">Ожидает</span></div>`).join('') || '<p class="no-comments">Нет заявок, требующих решения.</p>'}
                </div>
            </section>
            <section class="dashboard-card hr-panel activity-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">HR UPDATES</p><h2>Последняя активность</h2></div></div>
                <div class="hr-list">
                    ${(dashboard.activities || []).map((activity) => `
                        <div class="hr-list-row activity-hr-row"><span class="activity-feed-icon">${activity.action === 'APPROVED' ? '✓' : activity.action === 'REJECTED' ? '×' : '•'}</span><div><strong>${escapeHtml(activity.actor?.name || 'HR')}</strong><small>${escapeHtml(activity.summary)}</small></div><time>${new Date(activity.createdAt).toLocaleDateString('ru-RU')}</time></div>`).join('') || '<p class="no-comments">Активность появится здесь.</p>'}
                </div>
            </section>` : `
            <section class="dashboard-card hr-panel personal-leave-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">TIME OFF</p><h2>${isDepartmentManager ? 'Заявки отдела' : 'Мои заявки'}</h2></div><button class="text-action" data-go="time-off">Открыть календарь →</button></div>
                <div class="hr-list">
                    ${requests.slice(0, 5).map((request) => `
                        <div class="hr-list-row"><span class="leave-type-icon">${request.type === 'SICK' ? '+' : '☼'}</span><div><strong>${isDepartmentManager ? escapeHtml(request.user.name) : request.type === 'SICK' ? 'Больничный' : request.type === 'PERSONAL' ? 'Личный день' : 'Отпуск'}</strong><small>${dateValue(request.startDate)} — ${dateValue(request.endDate)}${isDepartmentManager ? ` · ${escapeHtml(request.user.department || 'Без отдела')}` : ''}</small></div><span class="request-status status-${request.status.toLowerCase()}">${request.status === 'APPROVED' ? 'Одобрено' : request.status === 'REJECTED' ? 'Отклонено' : 'На рассмотрении'}</span></div>`).join('') || '<p class="no-comments">Заявок пока нет. Подайте первую заявку на отпуск.</p>'}
                </div>
                <button class="hr-primary-action" data-go="time-off">+ Подать заявку</button>
            </section>
            <section class="dashboard-card hr-panel employee-profile-panel">
                <span class="profile-avatar">${escapeHtml(currentUser.name.trim().charAt(0).toUpperCase())}</span>
                <p class="eyebrow">МОЯ КОМАНДА</p><h2>${escapeHtml(currentUser.department || 'HR Flow')}</h2>
                <p>${escapeHtml(currentUser.position || 'Сотрудник')} · В команде с ${currentUser.startDate ? dateValue(currentUser.startDate) : 'даты регистрации'}</p>
                <button class="text-action" data-go="account">Мой профиль →</button>
            </section>
            <section class="dashboard-card hr-panel activity-panel">
                <div class="overview-panel-heading"><div><p class="eyebrow">ОБНОВЛЕНИЯ</p><h2>Последняя активность</h2></div></div>
                <div class="hr-list">
                    ${(dashboard.activities || []).map((activity) => `<div class="hr-list-row"><span class="activity-feed-icon">•</span><div><strong>${escapeHtml(activity.actor?.name || 'HR')}</strong><small>${escapeHtml(activity.summary)}</small></div><time>${new Date(activity.createdAt).toLocaleDateString('ru-RU')}</time></div>`).join('') || '<p class="no-comments">Активность появится здесь.</p>'}
                </div>
            </section>`;
        document.querySelectorAll('[data-go]').forEach((button) => {
            button.addEventListener('click', () => {
                currentPage = button.dataset.go;
                document.querySelectorAll('.menu-item').forEach((item) => item.classList.toggle('active', item.dataset.page === currentPage));
                showPage();
            });
        });
    } catch (error) {
        document.querySelector('#hrKpis').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}
async function refreshNotificationBadge() {
    const badge = document.querySelector('#notificationBadge');
    if (!badge) return;
    try {
        const { unreadCount } = await apiRequest('/notifications');
        badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
        badge.hidden = unreadCount === 0;
    } catch {
        badge.hidden = true;
    }
}

async function loadNotifications(content) {
    content.innerHTML = `
        <div class="page-heading">
            <div><p class="eyebrow">СОБЫТИЯ HR</p><h1>Уведомления</h1></div>
            <button id="markAllNotificationsRead" class="button-secondary">Прочитать все</button>
        </div>
        <div class="notification-list" id="notificationList"><p>Загрузка уведомлений...</p></div>`;
    try {
        const { notifications } = await apiRequest('/notifications');
        const list = document.querySelector('#notificationList');
        list.innerHTML = notifications.map((notification) => `
            <article class="notification-item ${notification.readAt ? '' : 'unread'}">
                <span class="notification-dot"></span>
                <div class="notification-copy">
                    <p>${escapeHtml(notification.message)}</p>
                    <small>${new Date(notification.createdAt).toLocaleString('ru-RU')}</small>
                </div>
                <button class="open-notification-task" data-id="${escapeHtml(notification.taskId || '')}" data-resource-type="${escapeHtml(notification.resourceType || '')}" data-notification-id="${escapeHtml(notification.id)}">${notification.taskId ? 'Открыть задачу' : notification.resourceType === 'INTERVIEW' ? 'К собеседованию' : notification.resourceType === 'ONBOARDING' ? 'Открыть чек-лист' : 'К заявке на отпуск'}</button>
            </article>`).join('') || '<div class="empty-state">Новых уведомлений нет.</div>';
        document.querySelector('#markAllNotificationsRead').addEventListener('click', async () => {
            await apiRequest('/notifications/read-all', { method: 'PATCH' });
            loadNotifications(content);
            refreshNotificationBadge();
        });
        list.querySelectorAll('.open-notification-task').forEach((button) => {
            button.addEventListener('click', async () => {
                if (button.closest('.notification-item').classList.contains('unread')) {
                    await apiRequest(`/notifications/${button.dataset.notificationId}/read`, { method: 'PATCH' });
                    refreshNotificationBadge();
                }
                if (button.dataset.id) return renderTaskDetails(content, button.dataset.id);
                currentPage = button.dataset.resourceType === 'INTERVIEW'
                    ? 'interviews'
                    : button.dataset.resourceType === 'ONBOARDING'
                        ? 'onboarding'
                        : 'time-off';
                document.querySelectorAll('.menu-item').forEach((item) => item.classList.toggle('active', item.dataset.page === currentPage));
                showPage();
            });
        });
    } catch (error) {
        document.querySelector('#notificationList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function loadReports(content) {
    const canRecruit = ['ADMIN', 'HR_MANAGER', 'RECRUITER'].includes(currentUser.role);
    const canManageTeam = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">PEOPLE ANALYTICS</p><h1>HR-отчёты</h1></div>
            <div class="report-actions">${canRecruit ? '<button data-export="candidates">Кандидаты CSV</button><button data-export="vacancies">Вакансии CSV</button>' : ''}${canManageTeam ? '<button data-export="employees">Сотрудники CSV</button>' : ''}<button data-export="time-off">Отпуска CSV</button><button class="button-secondary" id="printReport">Печать / PDF</button></div>
        </div>
        <div id="reportContent"><p>Формирование отчёта...</p></div>`;
    try {
        const { report } = await apiRequest('/hr/reports');
        const stages = [['NEW','Новые'],['SCREENING','Скрининг'],['INTERVIEW','Собеседования'],['OFFER','Офферы'],['HIRED','Наняты'],['REJECTED','Отказ']];
        const candidatesTotal = Object.values(report.candidates).reduce((sum, count) => sum + count, 0);
        document.querySelector('#reportContent').innerHTML = `
            <div class="report-stat-grid">
                <article class="dashboard-card stat-card"><span>Кандидаты</span><strong>${candidatesTotal}</strong></article>
                <article class="dashboard-card stat-card"><span>Открытые вакансии</span><strong>${report.vacancies.OPEN || 0}</strong></article>
                <article class="dashboard-card stat-card stat-progress"><span>Собеседования</span><strong>${report.interviewCount}</strong></article>
                <article class="dashboard-card stat-card stat-done"><span>Заявки на отпуск</span><strong>${report.timeOff.PENDING || 0}</strong></article>
                <article class="dashboard-card stat-card"><span>Шаги адаптации</span><strong>${(report.onboarding.TODO || 0) + (report.onboarding.IN_PROGRESS || 0)}</strong></article>
            </div>
            <section class="dashboard-card report-team">
                <h2>${canRecruit ? 'Воронка рекрутинга' : 'Статус заявок на отпуск'}</h2>
                ${canRecruit
                    ? stages.map(([stage, label]) => {
                        const count = report.candidates[stage] || 0;
                        const percent = candidatesTotal ? Math.round(count / candidatesTotal * 100) : 0;
                        return `<div class="report-employee"><div class="report-employee-info"><strong>${label}</strong><small>${count} кандидатов · ${percent}% воронки</small></div><div class="report-bar"><span style="width:${Math.max(count ? 8 : 0, percent)}%"></span></div></div>`;
                    }).join('')
                    : `<div class="leave-report-summary"><span>На рассмотрении <strong>${report.timeOff.PENDING || 0}</strong></span><span>Одобрено <strong>${report.timeOff.APPROVED || 0}</strong></span><span>Отклонено <strong>${report.timeOff.REJECTED || 0}</strong></span></div>`}
            </section>`;
        document.querySelectorAll('[data-export]').forEach((button) => {
            button.addEventListener('click', () => downloadHrCsv(button.dataset.export));
        });
        document.querySelector('#printReport').addEventListener('click', () => window.print());
    } catch (error) {
        document.querySelector('#reportContent').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function downloadHrCsv(dataset) {
    try {
        const blob = await apiDownload(`/hr/export/${dataset}`);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `hr-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    } catch (error) {
        alert(error.message);
    }
}

async function loadPersonalAccount(content) {
    const isAdmin = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">Профиль</p><h1>Личный кабинет</h1></div></div>
        <section class="dashboard-card profile-card">
            <div class="profile-avatar">${escapeHtml(currentUser.name.trim().charAt(0).toUpperCase())}</div>
            <div>
                <h2>${escapeHtml(currentUser.name)}</h2>
                <p>${escapeHtml(currentUser.email)}</p>
                <div class="profile-badges">
                    <span class="user-role">${escapeHtml(roleName(currentUser.role))}</span>
                    ${currentUser.position ? `<span class="position-badge">${escapeHtml(currentUser.position)}</span>` : ''}
                    ${currentUser.department ? `<span class="position-badge">${escapeHtml(currentUser.department)}</span>` : ''}
                </div>
                ${currentUser.startDate ? `<p class="profile-start-date">В команде с ${dateValue(currentUser.startDate)}</p>` : ''}
            </div>
        </section>
        <details class="dashboard-card profile-edit">
            <summary>Изменить профиль или пароль</summary>
            <form id="profileForm">
                <label>Имя<input name="name" value="${escapeHtml(currentUser.name)}" required></label>
                <label>Текущий пароль для смены пароля<input name="currentPassword" type="password" autocomplete="current-password"></label>
                <label>Новый пароль<input name="newPassword" type="password" minlength="8" autocomplete="new-password" placeholder="Необязательно, минимум 8 символов"></label>
                <button type="submit">Сохранить профиль</button>
                <p id="profileMessage" role="status"></p>
            </form>
        </details>
        <h2 class="section-title">${isAdmin ? 'Обзор HR-системы' : 'Моя рабочая область'}</h2>
        <div class="dashboard-cards" id="accountStats"><p>Загрузка кабинета...</p></div>
        <section class="account-activity">
            <h2>${isAdmin ? 'HR-команда' : 'Мои заявки'}</h2>
            <p id="accountTaskSummary">Загрузка данных...</p>
        </section>`;

    document.querySelector('#profileForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const body = { name: form.elements.name.value.trim() };
        if (form.elements.newPassword.value) {
            body.currentPassword = form.elements.currentPassword.value;
            body.newPassword = form.elements.newPassword.value;
        }
        try {
            const { user } = await apiRequest('/users/me', {
                method: 'PATCH',
                body: JSON.stringify(body),
            });
            currentUser = user;
            await loadPersonalAccount(content);
        } catch (error) {
            document.querySelector('#profileMessage').textContent = error.message;
        }
    });

    try {
        const [{ dashboard }, { report }, { requests }, employeesData] = await Promise.all([
            apiRequest('/hr/dashboard'),
            apiRequest('/hr/reports'),
            apiRequest('/hr/time-off'),
            isAdmin ? apiRequest('/users') : Promise.resolve({ employees: [] }),
        ]);
        document.querySelector('#accountStats').innerHTML = isAdmin ? `
            <article class="dashboard-card stat-card"><span>Сотрудники</span><strong>${dashboard.employeeCount}</strong></article>
            <article class="dashboard-card stat-card"><span>Вакансии</span><strong>${dashboard.openVacancies}</strong></article>
            <article class="dashboard-card stat-card stat-progress"><span>Кандидаты</span><strong>${dashboard.activeCandidates}</strong></article>
            <article class="dashboard-card stat-card"><span>Сотрудников</span><strong>${employeesData.employees.length}</strong></article>` : `
            <article class="dashboard-card stat-card"><span>Мои заявки</span><strong>${requests.length}</strong></article>
            <article class="dashboard-card stat-card"><span>На рассмотрении</span><strong>${report.timeOff.PENDING || 0}</strong></article>
            <article class="dashboard-card stat-card stat-progress"><span>Одобрено</span><strong>${report.timeOff.APPROVED || 0}</strong></article>
            <article class="dashboard-card stat-card"><span>Мой отдел</span><strong class="hr-stat-label">${escapeHtml(currentUser.department || '—')}</strong></article>`;
        document.querySelector('#accountTaskSummary').innerHTML = isAdmin
            ? `В команде <strong>${employeesData.employees.length}</strong> сотрудников, <strong>${dashboard.activeCandidates}</strong> кандидатов в активной воронке и <strong>${dashboard.pendingTimeOff}</strong> заявок ожидают решения.`
            : `Здесь отображаются только ваши HR-данные. Вопросы по отпуску можно направить HR-отделу.`;
    } catch (error) {
        document.querySelector('#accountStats').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
        document.querySelector('#accountTaskSummary').textContent = '';
    }
}

async function loadClients(content) {
    const isAdmin = currentUser.role === 'ADMIN';
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">Управление отношениями</p><h1>Клиенты</h1></div></div>
        <button id="addClientButton">+ Добавить клиента</button>
        <div id="clientFormSlot"></div>
        <div class="entity-grid" id="clientsContainer"><p>Загрузка клиентов...</p></div>`;
    document.querySelector('#addClientButton').addEventListener('click', () => renderClientForm(content));
    try {
        const { clients } = await apiRequest('/clients');
        const container = document.querySelector('#clientsContainer');
        if (!clients.length) {
            container.innerHTML = '<div class="empty-state">Клиентов пока нет.</div>';
            return;
        }
        container.innerHTML = clients.map((client) => `
            <article class="dashboard-card entity-card client-card">
                <div class="client-card-body">
                    <div class="card-title-row"><h3>${escapeHtml(client.name)}</h3><span class="client-dot"></span></div>
                    <p>${escapeHtml(client.company || 'Компания не указана')}</p>
                    <p>${escapeHtml(client.email || 'Email не указан')}</p>
                    <p>${escapeHtml(client.phone || 'Телефон не указан')}</p>
                </div>
                ${isAdmin ? `<div class="card-actions">
                    <button class="edit-client-button" data-id="${escapeHtml(client.id)}">Редактировать</button>
                    <button class="delete-client-button" data-id="${escapeHtml(client.id)}">Удалить</button>
                </div>` : ''}
            </article>`).join('');
        if (isAdmin) {
            container.querySelectorAll('.edit-client-button').forEach((button) => {
                button.addEventListener('click', () => {
                    const client = clients.find((item) => item.id === button.dataset.id);
                    renderClientForm(content, client);
                });
            });
            container.querySelectorAll('.delete-client-button').forEach((button) => {
                button.addEventListener('click', async () => {
                    if (!confirm('Удалить клиента?')) return;
                    try {
                        await apiRequest(`/clients/${button.dataset.id}`, { method: 'DELETE' });
                        loadClients(content);
                    } catch (error) {
                        alert(error.message);
                    }
                });
            });
        }
    } catch (error) {
        document.querySelector('#clientsContainer').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderClientForm(content, client = null) {
    const slot = document.querySelector('#clientFormSlot');
    slot.innerHTML = `
        <form class="editor-form" id="clientForm">
            <h2>${client ? 'Редактировать клиента' : 'Новый клиент'}</h2>
            <label>Имя / название<input id="clientName" required value="${escapeHtml(client?.name || '')}"></label>
            <label>Компания<input id="clientCompany" value="${escapeHtml(client?.company || '')}"></label>
            <label>Email<input id="clientEmail" type="email" value="${escapeHtml(client?.email || '')}"></label>
            <label>Телефон<input id="clientPhone" value="${escapeHtml(client?.phone || '')}"></label>
            <div class="form-actions"><button type="submit">Сохранить</button><button type="button" class="button-secondary" id="cancelClient">Отмена</button></div>
            <p id="clientMessage" role="alert"></p>
        </form>`;
    document.querySelector('#cancelClient').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#clientForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const body = {
            name: document.querySelector('#clientName').value.trim(),
            company: document.querySelector('#clientCompany').value.trim() || null,
            email: document.querySelector('#clientEmail').value.trim() || null,
            phone: document.querySelector('#clientPhone').value.trim() || null,
        };
        try {
            await apiRequest(client ? `/clients/${client.id}` : '/clients', {
                method: client ? 'PUT' : 'POST',
                body: JSON.stringify(body),
            });
            loadClients(content);
        } catch (error) {
            document.querySelector('#clientMessage').textContent = error.message;
        }
    });
}

async function loadTasks(content) {
    const isAdmin = currentUser.role === 'ADMIN';
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">Планирование и выполнение</p><h1>Задачи</h1></div></div>
        ${isAdmin ? '<button id="addTaskButton">+ Создать задачу</button>' : ''}
        <div id="taskFormSlot"></div>
        <div class="task-filter-grid">
            <label>Поиск<input id="taskSearch" type="search" placeholder="Название, описание, клиент, исполнитель"></label>
            <label>Исполнитель<select id="taskAssigneeFilter"><option value="all">Все исполнители</option></select></label>
            <label>Клиент<select id="taskClientFilter"><option value="all">Все клиенты</option></select></label>
            <label>Приоритет<select id="taskPriorityFilter"><option value="all">Любой приоритет</option><option value="HIGH">Высокий</option><option value="MEDIUM">Средний</option><option value="LOW">Низкий</option></select></label>
            <label>Срок<select id="taskDueFilter"><option value="all">Любой срок</option><option value="overdue">Просроченные</option><option value="next7">Ближайшие 7 дней</option><option value="none">Без срока</option></select></label>
            <label>С даты<input id="taskDueFrom" type="date"></label>
            <label>По дату<input id="taskDueTo" type="date"></label>
        </div>
        <div class="filter-row" id="taskFilters">
            <button class="filter-button active" data-status="ALL">Все</button>
            <button class="filter-button" data-status="TODO">Ожидают</button>
            <button class="filter-button" data-status="IN_PROGRESS">В работе</button>
            <button class="filter-button" data-status="DONE">Выполнены</button>
        </div>
        <div class="entity-grid" id="tasksContainer"><p>Загрузка задач...</p></div>`;
    if (isAdmin) {
        document.querySelector('#addTaskButton').addEventListener('click', () => renderTaskForm(content));
    }
    try {
        const [{ tasks }, { clients }, employeeData] = await Promise.all([
            apiRequest('/tasks'),
            apiRequest('/clients'),
            isAdmin ? apiRequest('/users') : Promise.resolve({ employees: [] }),
        ]);
        const assigneeFilter = document.querySelector('#taskAssigneeFilter');
        if (isAdmin) {
            assigneeFilter.insertAdjacentHTML('beforeend', '<option value="unassigned">Свободные</option>');
            employeeData.employees.forEach((employee) => {
                assigneeFilter.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)}</option>`);
            });
        } else {
            assigneeFilter.innerHTML = '<option value="all">Все доступные</option><option value="unassigned">Свободные</option><option value="mine">Мои задачи</option>';
        }
        clients.forEach((client) => {
            document.querySelector('#taskClientFilter').insertAdjacentHTML('beforeend', `<option value="${escapeHtml(client.id)}">${escapeHtml(client.name)}</option>`);
        });
        const container = document.querySelector('#tasksContainer');
        if (!tasks.length) {
            container.innerHTML = '<div class="empty-state">Задач пока нет.</div>';
            return;
        }
        container.innerHTML = tasks.map((task) => {
            const isAssignedToMe = task.assignedToId === currentUser.id;
            const isFree = !task.assignedToId;
            const canStart = !isAdmin && task.status === 'TODO' && (isFree || isAssignedToMe);
            const canComplete = !isAdmin && isAssignedToMe && task.status === 'IN_PROGRESS';
            const assignee = task.assignedTo
                ? `${task.assignedTo.name} · ${task.assignedTo.position || 'Сотрудник'}`
                : 'Свободная задача';
            const searchText = `${task.title} ${task.description || ''} ${task.client?.name || ''} ${task.assignedTo?.name || ''}`.toLocaleLowerCase('ru-RU');
            return `
                <article class="dashboard-card entity-card task-card" data-status="${escapeHtml(task.status)}" data-assignee-id="${escapeHtml(task.assignedToId || 'unassigned')}" data-client-id="${escapeHtml(task.clientId)}" data-priority="${escapeHtml(task.priority)}" data-due-date="${task.dueDate ? escapeHtml(new Date(task.dueDate).toISOString().slice(0, 10)) : ''}" data-search="${escapeHtml(searchText)}" data-task-id="${escapeHtml(task.id)}">
                    <div class="task-card-body">
                        <div class="card-title-row"><h3>${escapeHtml(task.title)}</h3><span class="status-badge status-${escapeHtml(task.status.toLowerCase())}">${statusName(task.status)}</span></div>
                        <p class="task-description">${escapeHtml(task.description || 'Описание не добавлено')}</p>
                        <div class="task-meta">
                            <span>Клиент: <strong>${escapeHtml(task.client?.name || 'Не указан')}</strong></span>
                            <span>Исполнитель: <strong>${escapeHtml(assignee)}</strong></span>
                            <span>Приоритет: <strong>${priorityName(task.priority)}</strong></span>
                            <span>Срок: <strong>${dateValue(task.dueDate)}</strong></span>
                        </div>
                    </div>
                    <div class="card-actions">
                        ${canStart ? `<button class="claim-task-button" data-id="${escapeHtml(task.id)}">${isFree ? 'Взять в работу' : 'Начать работу'}</button>` : ''}
                        ${canComplete ? `<button class="complete-task-button" data-id="${escapeHtml(task.id)}">Отметить выполненной</button>` : ''}
                        ${isAdmin ? `<button class="edit-task-button" data-id="${escapeHtml(task.id)}">Изменить / назначить</button><button class="delete-task-button" data-id="${escapeHtml(task.id)}">Удалить</button>` : ''}
                    </div>
                    <div class="task-comment-shortcut">
                        <span>Комментарии: ${task.comments?.length || 0}</span>
                        ${(isAdmin || isAssignedToMe) ? `<button class="open-task-comments" data-id="${escapeHtml(task.id)}">Добавить комментарий</button>` : ''}
                    </div>
            </article>`;
        }).join('');

        const cards = [...container.querySelectorAll('.task-card')];
        const applyTaskFilters = () => {
            const activeStatus = document.querySelector('.filter-button.active')?.dataset.status || 'ALL';
            const search = document.querySelector('#taskSearch').value.trim().toLocaleLowerCase('ru-RU');
            const assignee = document.querySelector('#taskAssigneeFilter').value;
            const clientId = document.querySelector('#taskClientFilter').value;
            const priority = document.querySelector('#taskPriorityFilter').value;
            const dueFilter = document.querySelector('#taskDueFilter').value;
            const dueFrom = document.querySelector('#taskDueFrom').value;
            const dueTo = document.querySelector('#taskDueTo').value;
            const now = new Date();
            const nextWeek = new Date(now.getTime() + 7 * 86400000);

            cards.forEach((card) => {
                const due = card.dataset.dueDate ? new Date(`${card.dataset.dueDate}T23:59:59`) : null;
                const matchesStatus = activeStatus === 'ALL' || card.dataset.status === activeStatus;
                const matchesSearch = !search || card.dataset.search.includes(search);
                const matchesAssignee = assignee === 'all'
                    || (assignee === 'mine' && card.dataset.assigneeId === currentUser.id)
                    || card.dataset.assigneeId === assignee;
                const matchesClient = clientId === 'all' || card.dataset.clientId === clientId;
                const matchesPriority = priority === 'all' || card.dataset.priority === priority;
                const matchesDueFilter = dueFilter === 'all'
                    || (dueFilter === 'none' && !due)
                    || (dueFilter === 'overdue' && due && due < now && card.dataset.status !== 'DONE')
                    || (dueFilter === 'next7' && due && due >= now && due <= nextWeek);
                const matchesDateRange = (!dueFrom || (due && card.dataset.dueDate >= dueFrom))
                    && (!dueTo || (due && card.dataset.dueDate <= dueTo));
                card.hidden = !(matchesStatus && matchesSearch && matchesAssignee && matchesClient && matchesPriority && matchesDueFilter && matchesDateRange);
            });
            let emptyMessage = container.querySelector('.task-filter-empty');
            const hasVisibleCards = cards.some((card) => !card.hidden);
            if (!hasVisibleCards && !emptyMessage) {
                emptyMessage = document.createElement('div');
                emptyMessage.className = 'empty-state task-filter-empty';
                emptyMessage.textContent = 'По выбранным фильтрам задачи не найдены.';
                container.prepend(emptyMessage);
            } else if (hasVisibleCards && emptyMessage) {
                emptyMessage.remove();
            }
        };

        document.querySelectorAll('.filter-button').forEach((button) => {
            button.addEventListener('click', () => {
                document.querySelectorAll('.filter-button').forEach((item) => item.classList.remove('active'));
                button.classList.add('active');
                applyTaskFilters();
            });
        });
        ['taskSearch'].forEach((id) => document.querySelector(`#${id}`).addEventListener('input', applyTaskFilters));
        ['taskAssigneeFilter', 'taskClientFilter', 'taskPriorityFilter', 'taskDueFilter', 'taskDueFrom', 'taskDueTo']
            .forEach((id) => document.querySelector(`#${id}`).addEventListener('change', applyTaskFilters));

        container.querySelectorAll('.open-task-comments').forEach((button) => {
            button.addEventListener('click', () => renderTaskDetails(content, button.dataset.id));
        });

        container.querySelectorAll('.claim-task-button').forEach((button) => {
            button.addEventListener('click', async () => {
                try {
                    await apiRequest(`/tasks/${button.dataset.id}/claim`, { method: 'PATCH' });
                    loadTasks(content);
                } catch (error) {
                    alert(error.message);
                    loadTasks(content);
                }
            });
        });
        container.querySelectorAll('.complete-task-button').forEach((button) => {
            button.addEventListener('click', async () => {
                try {
                    await apiRequest(`/tasks/${button.dataset.id}`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'DONE' }),
                    });
                    loadTasks(content);
                } catch (error) {
                    alert(error.message);
                }
            });
        });
        if (isAdmin) {
            container.querySelectorAll('.edit-task-button').forEach((button) => {
                button.addEventListener('click', () => {
                    renderTaskForm(content, tasks.find((task) => task.id === button.dataset.id));
                });
            });
            container.querySelectorAll('.delete-task-button').forEach((button) => {
                button.addEventListener('click', async () => {
                    if (!confirm('Удалить задачу?')) return;
                    try {
                        await apiRequest(`/tasks/${button.dataset.id}`, { method: 'DELETE' });
                        loadTasks(content);
                    } catch (error) {
                        alert(error.message);
                    }
                });
            });
        }
    } catch (error) {
        document.querySelector('#tasksContainer').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function renderTaskDetails(content, taskId) {
    content.innerHTML = '<p>Загрузка задачи...</p>';
    try {
        const { task } = await apiRequest(`/tasks/${taskId}`);
        const canComment = currentUser.role === 'ADMIN' || task.assignedToId === currentUser.id;
        const canAttach = canComment;
        const comments = task.comments || [];
        const attachments = task.attachments || [];
        const activities = task.activities || [];
        content.innerHTML = `
            <div class="task-detail-view">
                <button type="button" class="button-secondary" id="backToTasks">← Назад к задачам</button>
                <div class="task-detail-heading">
                    <div>
                        <p class="eyebrow">Карточка задачи</p>
                        <h1>${escapeHtml(task.title)}</h1>
                    </div>
                    <span class="status-badge status-${escapeHtml(task.status.toLowerCase())}">${statusName(task.status)}</span>
                </div>
                <section class="dashboard-card task-detail-summary">
                    <p>${escapeHtml(task.description || 'Описание не добавлено')}</p>
                    <div class="task-meta">
                        <span>Клиент: <strong>${escapeHtml(task.client?.name || 'Не указан')}</strong></span>
                        <span>Исполнитель: <strong>${escapeHtml(task.assignedTo?.name || 'Свободная задача')}</strong></span>
                        <span>Приоритет: <strong>${priorityName(task.priority)}</strong></span>
                        <span>Срок: <strong>${dateValue(task.dueDate)}</strong></span>
                    </div>
                </section>
                <section class="dashboard-card task-attachments">
                    <div class="discussion-heading">
                        <div><p class="eyebrow">Материалы</p><h2>Вложения <span>${attachments.length}</span></h2></div>
                    </div>
                    <div class="attachment-list">
                        ${attachments.map((attachment) => `
                            <div class="attachment-item">
                                <span class="attachment-icon">↧</span>
                                <div><strong>${escapeHtml(attachment.fileName)}</strong><small>${(attachment.size / 1024).toFixed(0)} КБ · ${escapeHtml(attachment.uploadedBy?.name || '')}</small></div>
                                <button type="button" class="download-attachment" data-id="${escapeHtml(attachment.id)}" data-name="${escapeHtml(attachment.fileName)}">Скачать</button>
                            </div>`).join('') || '<p class="no-comments">Вложений пока нет.</p>'}
                    </div>
                    ${canAttach ? `
                        <form class="attachment-form" id="attachmentForm">
                            <label for="attachmentFiles">Добавить файлы (до 5 МБ каждый)</label>
                            <input id="attachmentFiles" name="files" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx" required>
                            <button type="submit">Загрузить</button>
                            <p id="attachmentError" class="error-message" role="alert"></p>
                        </form>` : ''}
                </section>
                <section class="dashboard-card task-discussion">
                    <div class="discussion-heading">
                        <div><p class="eyebrow">Обсуждение</p><h2>Комментарии <span>${comments.length}</span></h2></div>
                    </div>
                    <div class="comment-list">
                        ${comments.map((comment) => `
                            <article class="comment-item">
                                <div class="comment-heading">
                                    <strong>${escapeHtml(comment.author?.name || 'Пользователь')}</strong>
                                    <span>${escapeHtml(comment.author?.position || roleName(comment.author?.role))}</span>
                                    <time>${new Date(comment.createdAt).toLocaleString('ru-RU')}</time>
                                </div>
                                <p>${escapeHtml(comment.content)}</p>
                            </article>`).join('') || '<p class="no-comments">Пока нет комментариев. Оставьте первый.</p>'}
                    </div>
                    ${canComment ? `
                        <form class="detail-comment-form" id="detailCommentForm">
                            <label for="commentContent">Новый комментарий</label>
                            <textarea id="commentContent" name="content" maxlength="3000" rows="6" placeholder="Опишите выполненную работу, результат или возникшую ошибку…" required></textarea>
                            <div class="comment-form-footer">
                                <small>До 3000 символов</small>
                                <button type="submit">Добавить комментарий</button>
                            </div>
                            <p id="commentError" class="error-message" role="alert"></p>
                        </form>` : ''}
                </section>
                <section class="dashboard-card task-history">
                    <div class="discussion-heading">
                        <div><p class="eyebrow">Аудит</p><h2>История задачи</h2></div>
                    </div>
                    <ol class="activity-list">
                        ${activities.map((activity) => `
                            <li class="activity-item">
                                <span class="activity-marker"></span>
                                <div><strong>${escapeHtml(activity.actor?.name || 'Пользователь')}</strong><p>${escapeHtml(activity.message)}</p><time>${new Date(activity.createdAt).toLocaleString('ru-RU')}</time></div>
                            </li>`).join('') || '<li class="no-comments">История пока пуста.</li>'}
                    </ol>
                </section>
            </div>`;
        document.querySelector('#backToTasks').addEventListener('click', () => loadTasks(content));
        document.querySelectorAll('.download-attachment').forEach((button) => {
            button.addEventListener('click', async () => {
                try {
                    const blob = await apiDownload(`/tasks/attachments/${button.dataset.id}/download`);
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = button.dataset.name;
                    link.click();
                    URL.revokeObjectURL(url);
                } catch (error) {
                    alert(error.message);
                }
            });
        });
        document.querySelector('#attachmentForm')?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const files = [...form.elements.files.files];
            const button = form.querySelector('button[type="submit"]');
            button.disabled = true;
            try {
                for (const file of files) {
                    if (file.size > 5 * 1024 * 1024) throw new Error(`${file.name}: размер больше 5 МБ`);
                    const dataBase64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(String(reader.result).split(',')[1]);
                        reader.onerror = () => reject(new Error(`Не удалось прочитать файл ${file.name}`));
                        reader.readAsDataURL(file);
                    });
                    await apiRequest(`/tasks/${taskId}/attachments`, {
                        method: 'POST',
                        body: JSON.stringify({ fileName: file.name, mimeType: file.type, dataBase64 }),
                    });
                }
                await renderTaskDetails(content, taskId);
            } catch (error) {
                document.querySelector('#attachmentError').textContent = error.message;
                button.disabled = false;
            }
        });
        document.querySelector('#detailCommentForm')?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const button = form.querySelector('button[type="submit"]');
            button.disabled = true;
            try {
                await apiRequest(`/tasks/${taskId}/comments`, {
                    method: 'POST',
                    body: JSON.stringify({ content: form.elements.content.value.trim() }),
                });
                await renderTaskDetails(content, taskId);
            } catch (error) {
                document.querySelector('#commentError').textContent = error.message;
                button.disabled = false;
            }
        });
    } catch (error) {
        content.innerHTML = `
            <button type="button" class="button-secondary" id="backToTasks">← Назад к задачам</button>
            <p class="error-message">${escapeHtml(error.message)}</p>`;
        document.querySelector('#backToTasks').addEventListener('click', () => loadTasks(content));
    }
}

async function renderTaskForm(content, task = null) {
    const slot = document.querySelector('#taskFormSlot');
    slot.innerHTML = '<p>Загрузка формы...</p>';
    try {
        const [{ clients }, { employees }] = await Promise.all([
            apiRequest('/clients'),
            apiRequest('/users'),
        ]);
        if (!clients.length) {
            slot.innerHTML = '<p class="empty-state">Сначала добавьте клиента, чтобы создать задачу.</p>';
            return;
        }
        const employeeOptions = employees.map((employee) => `
            <option value="${escapeHtml(employee.id)}" ${task?.assignedToId === employee.id ? 'selected' : ''}>
                ${escapeHtml(employee.name)} — ${escapeHtml(employee.position || 'Сотрудник')}
            </option>`).join('');
        slot.innerHTML = `
            <form class="editor-form" id="taskForm">
                <h2>${task ? 'Редактирование и назначение задачи' : 'Новая задача'}</h2>
                <label>Название<input id="taskTitle" required value="${escapeHtml(task?.title || '')}"></label>
                <label>Описание<textarea id="taskDescription">${escapeHtml(task?.description || '')}</textarea></label>
                <label>Клиент<select id="taskClient" required>${clients.map((client) => `<option value="${escapeHtml(client.id)}" ${task?.clientId === client.id ? 'selected' : ''}>${escapeHtml(client.name)}</option>`).join('')}</select></label>
                <label>Исполнитель<select id="taskAssignee"><option value="">Не назначен — свободная задача</option>${employeeOptions}</select></label>
                <div class="form-two-columns">
                    <label>Приоритет<select id="taskPriority">
                        <option value="LOW" ${task?.priority === 'LOW' ? 'selected' : ''}>Низкий</option>
                        <option value="MEDIUM" ${!task || task.priority === 'MEDIUM' ? 'selected' : ''}>Средний</option>
                        <option value="HIGH" ${task?.priority === 'HIGH' ? 'selected' : ''}>Высокий</option>
                    </select></label>
                    ${task ? `<label>Статус<select id="taskStatus">
                        <option value="TODO" ${task.status === 'TODO' ? 'selected' : ''}>Ожидает</option>
                        <option value="IN_PROGRESS" ${task.status === 'IN_PROGRESS' ? 'selected' : ''}>В работе</option>
                        <option value="DONE" ${task.status === 'DONE' ? 'selected' : ''}>Выполнена</option>
                    </select></label>` : '<span></span>'}
                </div>
                <label>Срок выполнения<input type="date" id="taskDueDate" value="${task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : ''}"></label>
                <div class="form-actions"><button type="submit">${task ? 'Сохранить' : 'Создать задачу'}</button><button type="button" class="button-secondary" id="cancelTask">Отмена</button></div>
                <p id="taskMessage" role="alert"></p>
            </form>`;
        document.querySelector('#cancelTask').addEventListener('click', () => { slot.innerHTML = ''; });
        document.querySelector('#taskForm').addEventListener('submit', async (event) => {
            event.preventDefault();
            const body = {
                title: document.querySelector('#taskTitle').value.trim(),
                description: document.querySelector('#taskDescription').value.trim() || null,
                clientId: document.querySelector('#taskClient').value,
                assignedToId: document.querySelector('#taskAssignee').value || null,
                priority: document.querySelector('#taskPriority').value,
                dueDate: document.querySelector('#taskDueDate').value || null,
            };
            if (task) body.status = document.querySelector('#taskStatus').value;
            try {
                await apiRequest(task ? `/tasks/${task.id}` : '/tasks', {
                    method: task ? 'PUT' : 'POST',
                    body: JSON.stringify(body),
                });
                loadTasks(content);
            } catch (error) {
                document.querySelector('#taskMessage').textContent = error.message;
            }
        });
    } catch (error) {
        slot.innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function loadHeadHunter(content, syncMessage = '') {
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">ПУБЛИЧНЫЕ ДАННЫЕ HH</p><h1>HeadHunter</h1><p class="overview-greeting">Найдите компанию и импортируйте опубликованные вакансии без OAuth-приложения.</p></div></div>
        <div id="hhUserAgentNotice"></div>
        ${syncMessage ? `<div class="hh-banner success">${escapeHtml(syncMessage)}</div>` : ''}
        <div id="hhPublicPanel"><p>Поиск публичного каталога...</p></div>`;
    try {
        const { company, imported, userAgentConfigured } = await apiRequest('/headhunter/status');
        document.querySelector('#hhUserAgentNotice').innerHTML = userAgentConfigured
            ? ''
            : '<div class="hh-banner warning">Добавьте в <code>server/.env</code> параметр <code>HH_USER_AGENT</code> с названием приложения и реальным контактным email, затем перезапустите сервер. Client ID и OAuth-приложение не нужны.</div>';
        const panel = document.querySelector('#hhPublicPanel');
        panel.innerHTML = `
            <div class="hh-public-layout">
                <section class="dashboard-card hh-public-search-card">
                    <div class="hh-public-card-heading"><span class="hh-logo-mark">hh</span><div><p class="eyebrow">ПУБЛИЧНЫЙ КАТАЛОГ</p><h2>Найти работодателя</h2></div></div>
                    <form id="publicEmployerSearch" class="hh-search-form">
                        <input name="search" type="search" minlength="2" placeholder="Название компании, например HR Flow" required>
                        <button type="submit">Найти</button>
                    </form>
                    <div id="publicEmployerResults" class="public-employer-results"></div>
                </section>
                <section class="dashboard-card hh-public-info-card">
                    ${company ? `
                        <div class="hh-selected-company">
                            <span class="hh-company-avatar">${escapeHtml(company.employerName.trim().charAt(0).toUpperCase())}</span>
                            <div><p class="eyebrow">ВЫБРАННАЯ КОМПАНИЯ</p><h2>${escapeHtml(company.employerName)}</h2><small>ID работодателя: ${escapeHtml(company.employerId)}</small></div>
                        </div>
                        <div class="hh-public-stats"><span><strong>${imported.vacancies}</strong> импортировано вакансий</span><span>${company.lastSyncedAt ? `Синхронизация: ${new Date(company.lastSyncedAt).toLocaleString('ru-RU')}` : 'Ещё не синхронизировалось'}</span></div>
                        <div class="hh-connection-actions"><button id="syncPublicVacancies">Синхронизировать вакансии</button><button id="clearPublicCompany" class="button-secondary">Сменить компанию</button><span id="publicSyncResult" role="status"></span></div>
                    ` : `
                        <div class="hh-public-explainer"><span class="privacy-icon">◎</span><div><p class="eyebrow">БЕЗ АВТОРИЗАЦИИ РАБОТОДАТЕЛЯ</p><h2>Только открытые вакансии</h2><p>Публичный API HH показывает опубликованные вакансии компаний. Отклики и личные данные кандидатов доступны только после OAuth работодателя и здесь не запрашиваются.</p></div></div>
                        <div class="hh-public-data-note">Кандидатов можно добавлять в HR Flow вручную.</div>
                    `}
                </section>
                ${company ? `<section class="dashboard-card hh-public-vacancies"><div class="overview-panel-heading"><div><p class="eyebrow">ИМПОРТИРОВАНО ИЗ HH</p><h2>Вакансии компании</h2></div><a class="hh-open-link" href="${escapeHtml(company.employerUrl || `https://hh.ru/employer/${company.employerId}`)}" target="_blank" rel="noreferrer">Страница на HH ↗</a></div>
                    <div class="hr-list">${imported.recentVacancies.map((vacancy) => `<div class="hr-list-row"><span class="hh-vacancy-icon">↗</span><div><strong>${escapeHtml(vacancy.title)}</strong><small>${escapeHtml(vacancy.department)} · ${vacancy._count.candidates} кандидатов в HR Flow</small></div>${vacancy.hhUrl ? `<a class="hh-open-link" href="${escapeHtml(vacancy.hhUrl)}" target="_blank" rel="noreferrer">Открыть ↗</a>` : ''}</div>`).join('') || '<p class="no-comments">Нажмите «Синхронизировать вакансии», чтобы получить открытые позиции.</p>'}</div>
                </section>` : ''}
            </div>`;
        if (!userAgentConfigured) {
            document.querySelectorAll('#publicEmployerSearch input, #publicEmployerSearch button').forEach((control) => { control.disabled = true; });
        }

        document.querySelector('#publicEmployerSearch').addEventListener('submit', async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const results = document.querySelector('#publicEmployerResults');
            results.innerHTML = '<p class="no-comments">Ищем компании…</p>';
            try {
                const { employers } = await apiRequest(`/headhunter/employers?search=${encodeURIComponent(form.elements.search.value.trim())}`);
                results.innerHTML = employers.map((employer) => `
                    <div class="public-employer-result">
                        ${employer.logo ? `<img src="${escapeHtml(employer.logo)}" alt="">` : '<span class="public-employer-placeholder">◇</span>'}
                        <div><strong>${escapeHtml(employer.name)}</strong><small>${employer.openVacancies} открытых вакансий</small></div>
                        <button class="select-public-employer" data-id="${escapeHtml(employer.id)}">Выбрать</button>
                    </div>`).join('') || '<p class="no-comments">Компании с таким названием не найдены.</p>';
                results.querySelectorAll('.select-public-employer').forEach((button) => {
                    button.addEventListener('click', async () => {
                        button.disabled = true;
                        try {
                            await apiRequest('/headhunter/company', {
                                method: 'POST',
                                body: JSON.stringify({ employerId: button.dataset.id }),
                            });
                            await loadHeadHunter(content);
                        } catch (error) {
                            alert(error.message);
                            button.disabled = false;
                        }
                    });
                });
            } catch (error) {
                results.innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
            }
        });

        document.querySelector('#syncPublicVacancies')?.addEventListener('click', async (event) => {
            const button = event.currentTarget;
            button.disabled = true;
            button.textContent = 'Загрузка вакансий…';
            try {
                const { summary } = await apiRequest('/headhunter/sync', { method: 'POST' });
                await loadHeadHunter(content, `Синхронизировано вакансий: ${summary.vacancies}. Отклики и данные кандидатов публично недоступны.`);
            } catch (error) {
                document.querySelector('#publicSyncResult').textContent = error.message;
                button.disabled = false;
                button.textContent = 'Повторить синхронизацию';
            }
        });
        document.querySelector('#clearPublicCompany')?.addEventListener('click', async () => {
            if (!confirm('Сменить выбранную компанию? Уже импортированные вакансии останутся в разделе вакансий.')) return;
            await apiRequest('/headhunter/company', { method: 'DELETE' });
            loadHeadHunter(content);
        });
    } catch (error) {
        document.querySelector('#hhPublicPanel').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}
async function loadCandidates(content) {
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">TALENT PIPELINE</p><h1>Кандидаты</h1><p class="overview-greeting">Ведите кандидатов от первого контакта до выхода в команду.</p></div></div>
        <div class="hr-toolbar">
            <input id="candidateSearch" type="search" placeholder="Поиск по имени, должности или email">
            <select id="candidateStageFilter"><option value="all">Все этапы</option><option value="NEW">Новые</option><option value="SCREENING">Скрининг</option><option value="INTERVIEW">Собеседование</option><option value="OFFER">Оффер</option><option value="HIRED">Наняты</option><option value="REJECTED">Отказ</option></select>
            <select id="candidateVacancyFilter"><option value="all">Все вакансии</option></select>
            <button id="addCandidateButton">+ Добавить кандидата</button>
        </div>
        <div id="candidateFormSlot"></div>
        <div class="hr-card-grid" id="candidateList"><p>Загрузка кандидатов...</p></div>`;
    try {
        const [{ candidates }, { vacancies }] = await Promise.all([
            apiRequest('/hr/candidates'),
            apiRequest('/hr/vacancies'),
        ]);
        const list = document.querySelector('#candidateList');
        const vacancyFilter = document.querySelector('#candidateVacancyFilter');
        vacancies.forEach((vacancy) => {
            vacancyFilter.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(vacancy.id)}">${escapeHtml(vacancy.title)}</option>`);
        });
        const render = () => {
            const search = document.querySelector('#candidateSearch').value.trim().toLocaleLowerCase('ru-RU');
            const stage = document.querySelector('#candidateStageFilter').value;
            const vacancyId = vacancyFilter.value;
            const visible = candidates.filter((candidate) => {
                const text = `${candidate.firstName} ${candidate.lastName} ${candidate.position} ${candidate.email || ''}`.toLocaleLowerCase('ru-RU');
                return (!search || text.includes(search))
                    && (stage === 'all' || candidate.stage === stage)
                    && (vacancyId === 'all'
                        || candidate.vacancyId === vacancyId
                        || candidate.applications.some((application) => application.vacancyId === vacancyId));
            });
            list.innerHTML = visible.map((candidate) => `
                <article class="dashboard-card hr-entity-card">
                    <div class="candidate-card-heading">
                        <span class="candidate-avatar">${escapeHtml(candidate.firstName[0] || '')}${escapeHtml(candidate.lastName[0] || '')}</span>
                        <div><h2>${escapeHtml(candidate.firstName)} ${escapeHtml(candidate.lastName)}</h2><p>${escapeHtml(candidate.position)}</p></div>
                        <span class="candidate-stage stage-${candidate.stage.toLowerCase()}">${candidateStageName(candidate.stage)}</span>
                    </div>
                    <div class="candidate-contact">
                        <span>${escapeHtml(candidate.email || 'Email не указан')}</span>
                        <span>${escapeHtml(candidate.phone || 'Телефон не указан')}</span>
                    </div>
                    <div class="candidate-vacancy-line"><span>Отклики / вакансии</span><strong>${escapeHtml([...new Set([candidate.vacancy?.title, ...candidate.applications.map((application) => application.vacancy?.title)].filter(Boolean))].join(', ') || 'Не привязан')}</strong></div>
                    <div class="candidate-card-footer">
                        <small>${candidate.applications.length} откликов · ${candidate._count.interviews} собеседований · ${escapeHtml(candidate.source || 'Источник не указан')}${candidate.applications.find((application) => application.hhUrl)?.hhUrl ? ` · <a class="hh-open-link" href="${escapeHtml(candidate.applications.find((application) => application.hhUrl).hhUrl)}" target="_blank" rel="noreferrer">Резюме HH ↗</a>` : ''}</small>
                        <div class="candidate-actions">
                            <select class="candidate-stage-select" data-id="${escapeHtml(candidate.id)}" aria-label="Этап кандидата">
                                ${[['NEW','Новый'],['SCREENING','Скрининг'],['INTERVIEW','Собеседование'],['OFFER','Оффер'],['HIRED','Нанят'],['REJECTED','Отказ']].map(([value,label]) => `<option value="${value}" ${candidate.stage === value ? 'selected' : ''}>${label}</option>`).join('')}
                            </select>
                            <button class="edit-candidate-button" data-id="${escapeHtml(candidate.id)}">Изменить</button>
                        </div>
                    </div>
                </article>`).join('') || '<div class="empty-state">Кандидаты по выбранным условиям не найдены.</div>';
            list.querySelectorAll('.candidate-stage-select').forEach((select) => {
                select.addEventListener('change', async () => {
                    try {
                        await apiRequest(`/hr/candidates/${select.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ stage: select.value }) });
                        loadCandidates(content);
                    } catch (error) { alert(error.message); }
                });
            });
            list.querySelectorAll('.edit-candidate-button').forEach((button) => {
                button.addEventListener('click', () => renderCandidateForm(content, vacancies, candidates.find((candidate) => candidate.id === button.dataset.id)));
            });
        };
        document.querySelector('#candidateSearch').addEventListener('input', render);
        document.querySelector('#candidateStageFilter').addEventListener('change', render);
        document.querySelector('#candidateVacancyFilter').addEventListener('change', render);
        document.querySelector('#addCandidateButton').addEventListener('click', () => renderCandidateForm(content, vacancies));
        render();
    } catch (error) {
        document.querySelector('#candidateList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderCandidateForm(content, vacancies, candidate = null) {
    const slot = document.querySelector('#candidateFormSlot');
    const isHeadHunterCandidate = Boolean(candidate?.hhResumeId || candidate?.applications?.some((application) => application.source === 'HEADHUNTER'));
    slot.innerHTML = `
        <form class="editor-form hr-editor-form" id="candidateForm">
            <div class="form-heading-row"><h2>${candidate ? 'Профиль кандидата' : 'Новый кандидат'}</h2><button type="button" class="button-secondary" id="closeCandidateForm">Закрыть</button></div>
            <div class="hr-form-grid">
                <label>Имя<input name="firstName" required value="${escapeHtml(candidate?.firstName || '')}"></label>
                <label>Фамилия<input name="lastName" required value="${escapeHtml(candidate?.lastName || '')}"></label>
                <label>Должность<input name="position" required value="${escapeHtml(candidate?.position || '')}"></label>
                <label>Email<input name="email" type="email" value="${escapeHtml(candidate?.email || '')}"></label>
                <label>Телефон<input name="phone" value="${escapeHtml(candidate?.phone || '')}"></label>
                <label>Источник<input name="source" placeholder="LinkedIn, рекомендация…" value="${escapeHtml(candidate?.source || '')}"></label>
                <label>Вакансия<select name="vacancyId"><option value="">Не выбрана</option>${vacancies.filter((vacancy) => vacancy.status === 'OPEN').map((vacancy) => `<option value="${escapeHtml(vacancy.id)}" ${candidate?.vacancyId === vacancy.id ? 'selected' : ''}>${escapeHtml(vacancy.title)}</option>`).join('')}</select></label>
            </div>
            ${candidate?.applications?.length ? `
                <section class="candidate-application-history">
                    <div class="overview-panel-heading"><div><p class="eyebrow">APPLICATION HISTORY</p><h3>История откликов</h3></div><strong>${candidate.applications.length}</strong></div>
                    <div class="application-history-list">
                        ${candidate.applications.map((application) => `
                            <div class="application-history-row">
                                <span class="hh-vacancy-icon">↗</span>
                                <div><strong>${escapeHtml(application.vacancy?.title || 'Вакансия удалена')}</strong><small>HeadHunter · ${escapeHtml(application.hhState || 'Отклик')} · ${application.hhUpdatedAt ? dateValue(application.hhUpdatedAt) : dateValue(application.createdAt)}</small></div>
                                ${application.hhUrl ? `<a class="hh-open-link" href="${escapeHtml(application.hhUrl)}" target="_blank" rel="noreferrer">Открыть на HH ↗</a>` : ''}
                            </div>`).join('')}
                    </div>
                </section>` : ''}
            <label>Заметки<textarea name="notes" rows="3">${escapeHtml(candidate?.notes || '')}</textarea></label>
            <div class="form-actions"><button type="submit">${candidate ? 'Сохранить изменения' : 'Добавить кандидата'}</button>${candidate ? `<button type="button" class="delete-candidate-button" id="deleteCandidate">${isHeadHunterCandidate ? 'Скрыть из HR Flow' : 'Удалить профиль'}</button>` : ''}</div>
            ${isHeadHunterCandidate ? '<small class="external-record-note">Отклики кандидата объединены из HeadHunter. Скрытие не удалит их на HH.</small>' : ''}
            <p id="candidateFormMessage" role="alert"></p>
        </form>
        ${candidate ? '<section class="dashboard-card candidate-history-panel"><div class="overview-panel-heading"><div><p class="eyebrow">AUDIT TRAIL</p><h2>История профиля</h2></div></div><div class="candidate-history-list" id="candidateHistoryList"><p>Загрузка истории...</p></div></section>' : ''}`;
    document.querySelector('#closeCandidateForm').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#candidateForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        body.vacancyId = body.vacancyId || null;
        try {
            await apiRequest(candidate ? `/hr/candidates/${candidate.id}` : '/hr/candidates', {
                method: candidate ? 'PATCH' : 'POST',
                body: JSON.stringify(body),
            });
            loadCandidates(content);
        } catch (error) {
            document.querySelector('#candidateFormMessage').textContent = error.message;
        }
    });
    document.querySelector('#deleteCandidate')?.addEventListener('click', async () => {
        const prompt = isHeadHunterCandidate
            ? 'Скрыть кандидата в HR Flow? Отклик в HeadHunter останется без изменений.'
            : 'Удалить профиль кандидата?';
        if (!confirm(prompt)) return;
        try {
            await apiRequest(`/hr/candidates/${candidate.id}`, { method: 'DELETE' });
            loadCandidates(content);
        } catch (error) { alert(error.message); }
    });
    if (candidate) {
        apiRequest(`/hr/candidates/${candidate.id}/history`)
            .then(({ history }) => {
                const historyList = document.querySelector('#candidateHistoryList');
                if (!historyList) return;
                historyList.innerHTML = history.map((entry) => `
                    <div class="candidate-history-row">
                        <span class="activity-marker"></span>
                        <div><strong>${escapeHtml(entry.actor?.name || 'Система')}</strong><p>${escapeHtml(entry.summary)}</p><time>${new Date(entry.createdAt).toLocaleString('ru-RU')}</time></div>
                    </div>`).join('') || '<p class="no-comments">История пока пуста.</p>';
            })
            .catch((error) => {
                const historyList = document.querySelector('#candidateHistoryList');
                if (historyList) historyList.innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
            });
    }
}

async function loadVacancies(content) {
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">HIRING</p><h1>Вакансии</h1><p class="overview-greeting">Управляйте открытыми позициями и отслеживайте воронку найма.</p></div></div>
        <div class="hr-toolbar"><div class="hr-toolbar-note">Открытые позиции и план найма</div><button id="addVacancyButton">+ Новая вакансия</button></div>
        <div id="vacancyFormSlot"></div>
        <div class="hr-card-grid" id="vacancyList"><p>Загрузка вакансий...</p></div>`;
    document.querySelector('#addVacancyButton').addEventListener('click', () => renderVacancyForm(content));
    try {
        const { vacancies } = await apiRequest('/hr/vacancies');
        const list = document.querySelector('#vacancyList');
        list.innerHTML = vacancies.map((vacancy) => `
            <article class="dashboard-card vacancy-card">
                <div class="vacancy-card-top"><span class="vacancy-icon">↗</span><div class="vacancy-badges">${vacancy.source === 'HEADHUNTER' ? '<span class="vacancy-source-badge">HeadHunter</span>' : ''}<span class="vacancy-state vacancy-${vacancy.status.toLowerCase()}">${vacancyStatusName(vacancy.status)}</span></div></div>
                <p class="eyebrow">${escapeHtml(vacancy.department)}</p>
                <h2>${escapeHtml(vacancy.title)}</h2>
                <p class="vacancy-description">${escapeHtml(vacancy.description || 'Описание вакансии пока не добавлено.')}</p>
                <div class="vacancy-meta"><span>${escapeHtml(vacancy.location || 'Локация не указана')}</span><span>${escapeHtml(vacancy.employmentType)}</span></div>
                <div class="vacancy-card-footer"><span><strong>${vacancy._count.candidates + vacancy._count.hhApplications}</strong> кандидатов</span><div class="vacancy-footer-actions">${vacancy.hhUrl ? `<a class="hh-open-link" href="${escapeHtml(vacancy.hhUrl)}" target="_blank" rel="noreferrer">На HH ↗</a>` : ''}<select class="vacancy-status-select" data-id="${escapeHtml(vacancy.id)}" aria-label="Статус вакансии" ${vacancy.source === 'HEADHUNTER' ? 'disabled title="Статус вакансии управляется в HeadHunter"' : ''}>
                    ${[['OPEN','Открыта'],['PAUSED','Приостановлена'],['CLOSED','Закрыта']].map(([value,label]) => `<option value="${value}" ${vacancy.status === value ? 'selected' : ''}>${label}</option>`).join('')}
                </select></div></div>
                ${vacancy.source === 'HEADHUNTER' ? `<div class="vacancy-actions"><small class="external-record-note">Управляется в HeadHunter</small><button class="archive-vacancy-button" data-id="${escapeHtml(vacancy.id)}">Скрыть в HR Flow</button></div>` : `<div class="vacancy-actions"><button class="edit-vacancy-button" data-id="${escapeHtml(vacancy.id)}">Редактировать</button><button class="delete-vacancy-button" data-id="${escapeHtml(vacancy.id)}">Удалить</button></div>`}
            </article>`).join('') || '<div class="empty-state">Вакансий пока нет. Создайте первую позицию.</div>';
        list.querySelectorAll('.vacancy-status-select').forEach((select) => {
            select.addEventListener('change', async () => {
                try {
                    await apiRequest(`/hr/vacancies/${select.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
                    loadVacancies(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.edit-vacancy-button').forEach((button) => {
            button.addEventListener('click', () => renderVacancyForm(content, vacancies.find((vacancy) => vacancy.id === button.dataset.id)));
        });
        list.querySelectorAll('.delete-vacancy-button').forEach((button) => {
            button.addEventListener('click', async () => {
                if (!confirm('Удалить вакансию? Кандидаты останутся в системе без привязки к ней.')) return;
                try {
                    await apiRequest(`/hr/vacancies/${button.dataset.id}`, { method: 'DELETE' });
                    loadVacancies(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.archive-vacancy-button').forEach((button) => {
            button.addEventListener('click', async () => {
                if (!confirm('Скрыть вакансию из HR Flow? В HeadHunter она останется опубликованной и не будет удалена.')) return;
                try {
                    await apiRequest(`/hr/vacancies/${button.dataset.id}`, { method: 'DELETE' });
                    loadVacancies(content);
                } catch (error) { alert(error.message); }
            });
        });
    } catch (error) {
        document.querySelector('#vacancyList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderVacancyForm(content, vacancy = null) {
    const slot = document.querySelector('#vacancyFormSlot');
    slot.innerHTML = `
        <form class="editor-form hr-editor-form" id="vacancyForm">
            <div class="form-heading-row"><h2>${vacancy ? 'Редактировать вакансию' : 'Открыть вакансию'}</h2><button type="button" class="button-secondary" id="closeVacancyForm">Закрыть</button></div>
            <div class="hr-form-grid">
                <label>Название позиции<input name="title" required placeholder="Например, Product Designer" value="${escapeHtml(vacancy?.title || '')}"></label>
                <label>Отдел<input name="department" required placeholder="Разработка, Дизайн…" value="${escapeHtml(vacancy?.department || '')}"></label>
                <label>Локация<input name="location" placeholder="Офис / удалённо" value="${escapeHtml(vacancy?.location || '')}"></label>
                <label>Тип занятости<select name="employmentType">${['Полная занятость','Частичная занятость','Контракт','Стажировка'].map((type) => `<option ${vacancy?.employmentType === type ? 'selected' : ''}>${type}</option>`).join('')}</select></label>
            </div>
            <label>Описание<textarea name="description" rows="4" placeholder="Ключевые обязанности и требования">${escapeHtml(vacancy?.description || '')}</textarea></label>
            <button type="submit">${vacancy ? 'Сохранить изменения' : 'Опубликовать вакансию'}</button><p id="vacancyFormMessage" role="alert"></p>
        </form>`;
    document.querySelector('#closeVacancyForm').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#vacancyForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
            await apiRequest(vacancy ? `/hr/vacancies/${vacancy.id}` : '/hr/vacancies', {
                method: vacancy ? 'PATCH' : 'POST',
                body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
            });
            loadVacancies(content);
        } catch (error) { document.querySelector('#vacancyFormMessage').textContent = error.message; }
    });
}

async function loadInterviews(content) {
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">TALENT CALENDAR</p><h1>Собеседования</h1><p class="overview-greeting">Планируйте встречи и сохраняйте обратную связь.</p></div></div>
        <div class="hr-toolbar"><div class="hr-toolbar-note">Расписание встреч с кандидатами</div><button id="addInterviewButton">+ Назначить встречу</button></div>
        <div id="interviewFormSlot"></div>
        <div class="hr-list interview-list" id="interviewList"><p>Загрузка собеседований...</p></div>`;
    try {
        const [{ interviews }, { candidates }, { employees }] = await Promise.all([
            apiRequest('/hr/interviews'),
            apiRequest('/hr/candidates'),
            apiRequest('/users'),
        ]);
        const list = document.querySelector('#interviewList');
        list.innerHTML = interviews.map((interview) => `
            <article class="dashboard-card interview-row-card">
                <span class="calendar-date"><strong>${new Date(interview.scheduledAt).toLocaleDateString('ru-RU', { day: '2-digit' })}</strong><small>${new Date(interview.scheduledAt).toLocaleDateString('ru-RU', { month: 'short' })}</small></span>
                <div class="interview-main"><p class="eyebrow">${interview.type === 'TECHNICAL' ? 'ТЕХНИЧЕСКОЕ' : interview.type === 'FINAL' ? 'ФИНАЛЬНОЕ' : 'ПЕРВИЧНОЕ'} СОБЕСЕДОВАНИЕ</p><h2>${escapeHtml(interview.candidate.firstName)} ${escapeHtml(interview.candidate.lastName)}</h2><p>${escapeHtml(interview.candidate.position)} · ${new Date(interview.scheduledAt).toLocaleString('ru-RU')}</p><small>Интервьюер: ${escapeHtml(interview.interviewer?.name || 'Не назначен')} · ${escapeHtml(interview.title)}</small></div>
                <select class="interview-status-select" data-id="${escapeHtml(interview.id)}">
                    ${[['PLANNED','Запланировано'],['COMPLETED','Проведено'],['CANCELLED','Отменено']].map(([value,label]) => `<option value="${value}" ${interview.status === value ? 'selected' : ''}>${label}</option>`).join('')}
                </select>
                <div class="interview-record-actions">
                    <button class="edit-interview-button" data-id="${escapeHtml(interview.id)}">Редактировать</button>
                    <button class="delete-interview-button" data-id="${escapeHtml(interview.id)}">Удалить</button>
                </div>
                <details class="interview-feedback">
                    <summary>${interview.feedback ? 'Обновить обратную связь' : 'Добавить обратную связь'}</summary>
                    <form class="interview-feedback-form" data-id="${escapeHtml(interview.id)}">
                        <textarea name="feedback" rows="3" placeholder="Результат встречи, впечатления, следующий шаг…">${escapeHtml(interview.feedback || '')}</textarea>
                        <button type="submit">Сохранить заметку</button>
                    </form>
                </details>
            </article>`).join('') || '<div class="empty-state">Собеседований пока нет. Назначьте первую встречу.</div>';
        list.querySelectorAll('.interview-status-select').forEach((select) => {
            select.addEventListener('change', async () => {
                try {
                    await apiRequest(`/hr/interviews/${select.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
                    loadInterviews(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.interview-feedback-form').forEach((form) => {
            form.addEventListener('submit', async (event) => {
                event.preventDefault();
                try {
                    await apiRequest(`/hr/interviews/${form.dataset.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ feedback: form.elements.feedback.value.trim() }),
                    });
                    loadInterviews(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.edit-interview-button').forEach((button) => {
            button.addEventListener('click', () => renderInterviewForm(
                content,
                candidates,
                employees,
                interviews.find((interview) => interview.id === button.dataset.id),
            ));
        });
        list.querySelectorAll('.delete-interview-button').forEach((button) => {
            button.addEventListener('click', async () => {
                if (!confirm('Удалить собеседование?')) return;
                try {
                    await apiRequest(`/hr/interviews/${button.dataset.id}`, { method: 'DELETE' });
                    loadInterviews(content);
                } catch (error) { alert(error.message); }
            });
        });
        document.querySelector('#addInterviewButton').addEventListener('click', () => renderInterviewForm(content, candidates, employees));
    } catch (error) {
        document.querySelector('#interviewList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderInterviewForm(content, candidates, employees, interview = null) {
    const slot = document.querySelector('#interviewFormSlot');
    const eligibleCandidates = candidates.filter((candidate) => !['HIRED', 'REJECTED'].includes(candidate.stage) || candidate.id === interview?.candidateId);
    slot.innerHTML = `
        <form class="editor-form hr-editor-form" id="interviewForm">
            <div class="form-heading-row"><h2>${interview ? 'Редактировать собеседование' : 'Назначить собеседование'}</h2><button type="button" class="button-secondary" id="closeInterviewForm">Закрыть</button></div>
            <div class="hr-form-grid">
                <label>Тема встречи<input name="title" required placeholder="Знакомство с командой" value="${escapeHtml(interview?.title || '')}"></label>
                <label>Этап<select name="type">${[['SCREENING','Первичное'],['TECHNICAL','Техническое'],['FINAL','Финальное']].map(([value,label]) => `<option value="${value}" ${interview?.type === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
                <label>Кандидат<select name="candidateId" required>${eligibleCandidates.map((candidate) => `<option value="${escapeHtml(candidate.id)}" ${interview?.candidateId === candidate.id ? 'selected' : ''}>${escapeHtml(candidate.firstName)} ${escapeHtml(candidate.lastName)} — ${escapeHtml(candidate.position)}</option>`).join('')}</select></label>
                <label>Интервьюер<select name="interviewerId"><option value="">Не назначен</option>${employees.map((employee) => `<option value="${escapeHtml(employee.id)}" ${interview?.interviewerId === employee.id ? 'selected' : ''}>${escapeHtml(employee.name)} · ${escapeHtml(employee.position || 'Сотрудник')}</option>`).join('')}</select></label>
                <label>Дата и время<input name="scheduledAt" type="datetime-local" required value="${datetimeLocalValue(interview?.scheduledAt)}"></label>
            </div>
            ${eligibleCandidates.length ? `<button type="submit">${interview ? 'Сохранить изменения' : 'Сохранить в календарь'}</button>` : '<p class="empty-state">Сначала добавьте кандидата в воронку.</p>'}
            <p id="interviewFormMessage" role="alert"></p>
        </form>`;
    document.querySelector('#closeInterviewForm').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#interviewForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
            await apiRequest(interview ? `/hr/interviews/${interview.id}` : '/hr/interviews', {
                method: interview ? 'PATCH' : 'POST',
                body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
            });
            loadInterviews(content);
        } catch (error) { document.querySelector('#interviewFormMessage').textContent = error.message; }
    });
}

async function loadTimeOff(content) {
    const canReview = ['ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'].includes(currentUser.role);
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">PEOPLE CARE</p><h1>Отпуска и отсутствия</h1><p class="overview-greeting">${canReview ? currentUser.role === 'DEPARTMENT_MANAGER' ? 'Заявки сотрудников вашего отдела.' : 'Рассматривайте заявки команды и планируйте отсутствие.' : 'Подайте заявку и следите за её статусом.'}</p></div></div>
        <div class="hr-toolbar"><div class="hr-toolbar-note">${canReview ? 'Заявки на отсутствие' : 'Ваши заявки на отсутствие'}</div><button id="newTimeOffButton">+ Подать заявку</button></div>
        <div id="timeOffFormSlot"></div>
        <div class="hr-list timeoff-request-list" id="timeOffList"><p>Загрузка заявок...</p></div>`;
    document.querySelector('#newTimeOffButton').addEventListener('click', () => renderTimeOffForm(content));
    try {
        const { requests } = await apiRequest('/hr/time-off');
        const list = document.querySelector('#timeOffList');
        list.innerHTML = requests.map((request) => `
            <article class="dashboard-card timeoff-request-card">
                <span class="leave-type-icon">${request.type === 'SICK' ? '+' : request.type === 'PERSONAL' ? '◦' : '☼'}</span>
                <div class="timeoff-request-main"><p class="eyebrow">${timeOffTypeName(request.type)}</p><h2>${escapeHtml(request.user.name)}</h2><p>${dateValue(request.startDate)} — ${dateValue(request.endDate)}</p>${request.reason ? `<small>${escapeHtml(request.reason)}</small>` : ''}${request.reviewer ? `<small>Рассмотрел: ${escapeHtml(request.reviewer.name)}</small>` : ''}</div>
                <span class="request-status status-${request.status.toLowerCase()}">${timeOffStatusName(request.status)}</span>
                ${canReview && request.status === 'PENDING' && request.userId !== currentUser.id ? `<div class="timeoff-actions"><button class="approve-timeoff" data-id="${escapeHtml(request.id)}">Одобрить</button><button class="reject-timeoff" data-id="${escapeHtml(request.id)}">Отклонить</button></div>` : ''}
            </article>`).join('') || '<div class="empty-state">Заявок пока нет.</div>';
        for (const [selector, status] of [['.approve-timeoff', 'APPROVED'], ['.reject-timeoff', 'REJECTED']]) {
            list.querySelectorAll(selector).forEach((button) => {
                button.addEventListener('click', async () => {
                    try {
                        await apiRequest(`/hr/time-off/${button.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
                        loadTimeOff(content);
                    } catch (error) { alert(error.message); }
                });
            });
        }
    } catch (error) {
        document.querySelector('#timeOffList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderTimeOffForm(content) {
    const slot = document.querySelector('#timeOffFormSlot');
    slot.innerHTML = `
        <form class="editor-form hr-editor-form" id="timeOffForm">
            <div class="form-heading-row"><h2>Новая заявка</h2><button type="button" class="button-secondary" id="closeTimeOffForm">Закрыть</button></div>
            <div class="hr-form-grid">
                <label>Тип отсутствия<select name="type"><option value="VACATION">Отпуск</option><option value="SICK">Больничный</option><option value="PERSONAL">Личный день</option></select></label>
                <label>С даты<input name="startDate" type="date" required></label>
                <label>По дату<input name="endDate" type="date" required></label>
            </div>
            <label>Комментарий<textarea name="reason" rows="3" placeholder="Дополнительная информация для HR"></textarea></label>
            <button type="submit">Отправить на согласование</button><p id="timeOffFormMessage" role="alert"></p>
        </form>`;
    document.querySelector('#closeTimeOffForm').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#timeOffForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
            await apiRequest('/hr/time-off', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
            loadTimeOff(content);
        } catch (error) { document.querySelector('#timeOffFormMessage').textContent = error.message; }
    });
}

async function loadHrCalendar(content) {
    const canRecruit = ['ADMIN', 'HR_MANAGER', 'RECRUITER'].includes(currentUser.role);
    const canViewTeam = ['ADMIN', 'HR_MANAGER', 'RECRUITER', 'DEPARTMENT_MANAGER'].includes(currentUser.role);
    let activeMonth = new Date();
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">TEAM PLANNING</p><h1>Календарь команды</h1><p class="overview-greeting">Собеседования и запланированные отсутствия.</p></div></div>
        <div class="calendar-toolbar">
            <button type="button" class="button-secondary" id="calendarPrevious">←</button>
            <input id="calendarMonth" type="month">
            <button type="button" class="button-secondary" id="calendarNext">→</button>
            ${canViewTeam ? '<select id="calendarEmployeeFilter"><option value="ALL">Вся команда</option></select>' : ''}
            ${canRecruit ? '<select id="calendarVacancyFilter"><option value="ALL">Все вакансии</option></select>' : ''}
            <select id="calendarStatusFilter"><option value="ALL">Все события</option><option value="PLANNED">Собеседования</option><option value="PENDING">Ожидают отпуск</option><option value="APPROVED">Отпуск одобрен</option><option value="COMPLETED">Собеседования проведены</option></select>
        </div>
        <div class="calendar-weekdays"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div>
        <div class="hr-calendar-grid" id="calendarGrid"><p>Загрузка календаря...</p></div>
        <section class="dashboard-card calendar-agenda"><div class="overview-panel-heading"><div><p class="eyebrow">AGENDA</p><h2>События месяца</h2></div></div><div class="hr-list" id="calendarAgenda"></div></section>`;

    try {
        const [employeeData, vacancyData] = await Promise.all([
            canViewTeam ? apiRequest('/users') : Promise.resolve({ employees: [] }),
            canRecruit ? apiRequest('/hr/vacancies') : Promise.resolve({ vacancies: [] }),
        ]);
        if (canViewTeam) {
            employeeData.employees.forEach((employee) => {
                document.querySelector('#calendarEmployeeFilter').insertAdjacentHTML(
                    'beforeend',
                    `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)} · ${escapeHtml(employee.department || 'без отдела')}</option>`,
                );
            });
        }
        if (canRecruit) {
            vacancyData.vacancies.forEach((vacancy) => {
                document.querySelector('#calendarVacancyFilter').insertAdjacentHTML('beforeend', `<option value="${escapeHtml(vacancy.id)}">${escapeHtml(vacancy.title)}</option>`);
            });
        }

        const monthInput = document.querySelector('#calendarMonth');
        const setMonthValue = () => {
            monthInput.value = `${activeMonth.getFullYear()}-${String(activeMonth.getMonth() + 1).padStart(2, '0')}`;
        };
        const render = async () => {
            setMonthValue();
            const first = new Date(activeMonth.getFullYear(), activeMonth.getMonth(), 1);
            const last = new Date(activeMonth.getFullYear(), activeMonth.getMonth() + 1, 0);
            const params = new URLSearchParams({
                from: `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-01`,
                to: `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`,
                status: document.querySelector('#calendarStatusFilter').value,
            });
            const employeeId = document.querySelector('#calendarEmployeeFilter')?.value;
            const vacancyId = document.querySelector('#calendarVacancyFilter')?.value;
            if (employeeId && employeeId !== 'ALL') params.set('userId', employeeId);
            if (vacancyId && vacancyId !== 'ALL') params.set('vacancyId', vacancyId);
            const { events } = await apiRequest(`/hr/calendar?${params}`);
            const grid = document.querySelector('#calendarGrid');
            const startOffset = (first.getDay() + 6) % 7;
            const cells = [];
            for (let blank = 0; blank < startOffset; blank += 1) cells.push('<div class="calendar-day is-empty"></div>');
            for (let day = 1; day <= last.getDate(); day += 1) {
                const date = new Date(activeMonth.getFullYear(), activeMonth.getMonth(), day);
                const dayEvents = events.filter((item) => {
                    const eventStart = new Date(item.start);
                    const eventEnd = new Date(item.end);
                    const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
                    return dateOnly >= new Date(eventStart.getFullYear(), eventStart.getMonth(), eventStart.getDate())
                        && dateOnly <= new Date(eventEnd.getFullYear(), eventEnd.getMonth(), eventEnd.getDate());
                });
                const isToday = date.toDateString() === new Date().toDateString();
                cells.push(`
                    <div class="calendar-day ${isToday ? 'is-today' : ''}">
                        <span class="calendar-day-number">${day}</span>
                        ${dayEvents.slice(0, 3).map((item) => `<span class="calendar-event-chip ${item.type === 'TIME_OFF' ? 'leave-event' : 'interview-event'}" title="${escapeHtml(item.title)} · ${escapeHtml(item.employee)}">${item.type === 'TIME_OFF' ? 'Отпуск' : new Date(item.start).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} · ${escapeHtml(item.title)}</span>`).join('')}
                        ${dayEvents.length > 3 ? `<small class="calendar-more">ещё ${dayEvents.length - 3}</small>` : ''}
                    </div>`);
            }
            while (cells.length % 7) cells.push('<div class="calendar-day is-empty"></div>');
            grid.innerHTML = cells.join('');
            document.querySelector('#calendarAgenda').innerHTML = events.map((item) => `
                <div class="hr-list-row calendar-agenda-row">
                    <span class="calendar-agenda-icon ${item.type === 'TIME_OFF' ? 'leave-event' : 'interview-event'}">${item.type === 'TIME_OFF' ? '☼' : '◷'}</span>
                    <div><strong>${escapeHtml(item.title)}</strong><small>${item.type === 'TIME_OFF' ? timeOffTypeName(item.timeOffType) : `${escapeHtml(item.candidatePosition || '')} · ${escapeHtml(item.vacancyName || '')}`}</small><small>${escapeHtml(item.employee)} · ${item.status}</small></div>
                    <time>${dateValue(item.start)}${item.type === 'INTERVIEW' ? ` · ${new Date(item.start).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : ` — ${dateValue(item.end)}`}</time>
                </div>`).join('') || '<p class="no-comments">В этом месяце событий нет.</p>';
        };
        document.querySelector('#calendarPrevious').addEventListener('click', () => { activeMonth = new Date(activeMonth.getFullYear(), activeMonth.getMonth() - 1, 1); render(); });
        document.querySelector('#calendarNext').addEventListener('click', () => { activeMonth = new Date(activeMonth.getFullYear(), activeMonth.getMonth() + 1, 1); render(); });
        monthInput.addEventListener('change', () => {
            const [year, month] = monthInput.value.split('-').map(Number);
            if (year && month) { activeMonth = new Date(year, month - 1, 1); render(); }
        });
        document.querySelector('#calendarStatusFilter').addEventListener('change', render);
        document.querySelector('#calendarEmployeeFilter')?.addEventListener('change', render);
        document.querySelector('#calendarVacancyFilter')?.addEventListener('change', render);
        await render();
    } catch (error) {
        document.querySelector('#calendarGrid').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderOnboardingTemplateManager(content, templates) {
    const container = document.querySelector('#onboardingTemplates');
    container.innerHTML = `
        <form class="editor-form hr-editor-form template-create-form" id="createOnboardingTemplate">
            <h3>Новый шаблон</h3>
            <div class="hr-form-grid">
                <label>Название<input name="name" required placeholder="Например, Разработчик"></label>
                <label>Для роли<select name="targetRole"><option value="">Любая роль</option><option value="EMPLOYEE">Сотрудник</option><option value="RECRUITER">Рекрутер</option><option value="DEPARTMENT_MANAGER">Руководитель отдела</option><option value="HR_MANAGER">HR-менеджер</option></select></label>
                <label>Для отдела (необязательно)<input name="department" placeholder="Например, Разработка"></label>
                <label class="template-default-toggle"><input name="isDefault" type="checkbox"><span>Сделать шаблон основным</span></label>
            </div>
            <button type="submit">Создать шаблон</button><p id="templateCreateMessage" role="alert"></p>
        </form>
        <div class="template-list">
            ${templates.map((template) => `
                <article class="dashboard-card onboarding-template-card">
                    <div class="template-card-header">
                        <div><p class="eyebrow">${escapeHtml(template.targetRole || 'ВСЕ РОЛИ')}${template.department ? ` · ${escapeHtml(template.department)}` : ''}</p><h3>${escapeHtml(template.name)}</h3></div>
                        <div class="template-card-actions">
                            ${template.isDefault ? '<span class="default-template-badge">Основной</span>' : '<button type="button" class="set-default-template" data-id="${escapeHtml(template.id)}">Сделать основным</button>'}
                            <button type="button" class="toggle-template-active" data-id="${escapeHtml(template.id)}" data-active="${template.active}">${template.active ? 'Отключить' : 'Включить'}</button>
                            <button type="button" class="delete-onboarding-template" data-id="${escapeHtml(template.id)}">Удалить</button>
                        </div>
                    </div>
                    <div class="template-items-list">
                        ${template.items.map((item) => `
                            <details class="template-item-editor">
                                <summary><span>${escapeHtml(item.title)}</span><small>${item.daysAfterStart === 0 ? 'В день выхода' : `Через ${item.daysAfterStart} дн.`}</small></summary>
                                <form class="template-item-update" data-template-id="${escapeHtml(template.id)}" data-item-id="${escapeHtml(item.id)}">
                                    <label>Название<input name="title" value="${escapeHtml(item.title)}" required></label>
                                    <label>Описание<textarea name="description" rows="2">${escapeHtml(item.description || '')}</textarea></label>
                                    <label>Дней от даты выхода<input name="daysAfterStart" type="number" min="0" max="3650" value="${item.daysAfterStart}" required></label>
                                    <div class="template-item-actions"><button type="submit">Сохранить</button><button type="button" class="delete-template-item" data-template-id="${escapeHtml(template.id)}" data-item-id="${escapeHtml(item.id)}">Удалить пункт</button></div>
                                </form>
                            </details>`).join('') || '<p class="no-comments">В шаблоне пока нет шагов.</p>'}
                    </div>
                    <form class="template-item-add" data-template-id="${escapeHtml(template.id)}">
                        <input name="title" placeholder="Добавить шаг адаптации" required>
                        <input name="daysAfterStart" type="number" min="0" max="3650" value="0" aria-label="Дней от даты выхода">
                        <button type="submit">Добавить пункт</button>
                    </form>
                </article>`).join('') || '<div class="empty-state">Создайте первый шаблон адаптации.</div>'}
        </div>`;

    document.querySelector('#createOnboardingTemplate').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        data.targetRole = data.targetRole || null;
        data.isDefault = form.elements.isDefault.checked;
        try {
            await apiRequest('/hr/onboarding/templates', { method: 'POST', body: JSON.stringify(data) });
            loadOnboarding(content);
        } catch (error) { document.querySelector('#templateCreateMessage').textContent = error.message; }
    });
    container.querySelectorAll('.set-default-template').forEach((button) => {
        button.addEventListener('click', async () => {
            try {
                await apiRequest(`/hr/onboarding/templates/${button.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ isDefault: true }) });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
    container.querySelectorAll('.toggle-template-active').forEach((button) => {
        button.addEventListener('click', async () => {
            try {
                await apiRequest(`/hr/onboarding/templates/${button.dataset.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ active: button.dataset.active !== 'true' }),
                });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
    container.querySelectorAll('.delete-onboarding-template').forEach((button) => {
        button.addEventListener('click', async () => {
            if (!confirm('Удалить шаблон? Уже созданные чек-листы сотрудников останутся.')) return;
            try {
                await apiRequest(`/hr/onboarding/templates/${button.dataset.id}`, { method: 'DELETE' });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
    container.querySelectorAll('.template-item-add').forEach((form) => {
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            try {
                await apiRequest(`/hr/onboarding/templates/${form.dataset.templateId}/items`, {
                    method: 'POST',
                    body: JSON.stringify(Object.fromEntries(new FormData(form))),
                });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
    container.querySelectorAll('.template-item-update').forEach((form) => {
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            try {
                await apiRequest(`/hr/onboarding/templates/${form.dataset.templateId}/items/${form.dataset.itemId}`, {
                    method: 'PATCH',
                    body: JSON.stringify(Object.fromEntries(new FormData(form))),
                });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
    container.querySelectorAll('.delete-template-item').forEach((button) => {
        button.addEventListener('click', async () => {
            try {
                await apiRequest(`/hr/onboarding/templates/${button.dataset.templateId}/items/${button.dataset.itemId}`, { method: 'DELETE' });
                loadOnboarding(content);
            } catch (error) { alert(error.message); }
        });
    });
}

async function loadOnboarding(content) {
    const canAssign = ['ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'].includes(currentUser.role);
    const canManageTemplates = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">EMPLOYEE LIFECYCLE</p><h1>Адаптация сотрудников</h1><p class="overview-greeting">${canAssign ? 'Чек-листы команды и контроль сроков.' : 'Ваш план адаптации и первые шаги в команде.'}</p></div></div>
        ${canManageTemplates ? '<details class="dashboard-card template-management"><summary>Шаблоны адаптации</summary><div id="onboardingTemplates"><p>Загрузка шаблонов...</p></div></details>' : ''}
        ${canAssign ? '<div class="hr-toolbar"><div class="hr-toolbar-note">Планы адаптации команды</div><button id="addOnboardingItem">+ Добавить шаг</button></div><div id="onboardingFormSlot"></div>' : ''}
        <div class="onboarding-list" id="onboardingList"><p>Загрузка чек-листов...</p></div>`;
    try {
        const [{ items }, employeeData, templateData] = await Promise.all([
            apiRequest('/hr/onboarding'),
            canAssign ? apiRequest('/users') : Promise.resolve({ employees: [] }),
            canManageTemplates ? apiRequest('/hr/onboarding/templates') : Promise.resolve({ templates: [] }),
        ]);
        if (canManageTemplates) renderOnboardingTemplateManager(content, templateData.templates);
        const list = document.querySelector('#onboardingList');
        list.innerHTML = items.map((item) => `
            <article class="dashboard-card onboarding-item ${item.status === 'DONE' ? 'is-complete' : ''}">
                <span class="onboarding-check">${item.status === 'DONE' ? '✓' : item.status === 'IN_PROGRESS' ? '↗' : '○'}</span>
                <div class="onboarding-item-main">
                    <p class="eyebrow">${escapeHtml(item.employee.department || 'КОМАНДА')} · ${escapeHtml(item.employee.name)}</p>
                    <h2>${escapeHtml(item.title)}</h2>
                    ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
                    <small>${item.dueDate ? `Срок: ${dateValue(item.dueDate)}` : 'Без срока'} · Добавил(а): ${escapeHtml(item.createdBy.name)}</small>
                </div>
                <div class="onboarding-item-actions">
                    ${canAssign ? `<select class="onboarding-status" data-id="${escapeHtml(item.id)}" aria-label="Статус адаптации">${[['TODO','К выполнению'],['IN_PROGRESS','В процессе'],['DONE','Выполнено']].map(([value,label]) => `<option value="${value}" ${item.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select><button class="delete-onboarding-item" data-id="${escapeHtml(item.id)}">Удалить</button>` : item.status !== 'DONE' ? `<button class="complete-onboarding-item" data-id="${escapeHtml(item.id)}">Отметить выполненным</button>` : '<span class="completed-label">Выполнено</span>'}
                </div>
            </article>`).join('') || '<div class="empty-state">Шагов адаптации пока нет.</div>';
        list.querySelectorAll('.onboarding-status').forEach((select) => {
            select.addEventListener('change', async () => {
                try {
                    await apiRequest(`/hr/onboarding/${select.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
                    loadOnboarding(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.complete-onboarding-item').forEach((button) => {
            button.addEventListener('click', async () => {
                try {
                    await apiRequest(`/hr/onboarding/${button.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'DONE' }) });
                    loadOnboarding(content);
                } catch (error) { alert(error.message); }
            });
        });
        list.querySelectorAll('.delete-onboarding-item').forEach((button) => {
            button.addEventListener('click', async () => {
                if (!confirm('Удалить шаг из чек-листа?')) return;
                try {
                    await apiRequest(`/hr/onboarding/${button.dataset.id}`, { method: 'DELETE' });
                    loadOnboarding(content);
                } catch (error) { alert(error.message); }
            });
        });
        document.querySelector('#addOnboardingItem')?.addEventListener('click', () => renderOnboardingForm(content, employeeData.employees));
    } catch (error) {
        document.querySelector('#onboardingList').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

function renderOnboardingForm(content, employees) {
    const slot = document.querySelector('#onboardingFormSlot');
    slot.innerHTML = `
        <form class="editor-form hr-editor-form" id="onboardingForm">
            <div class="form-heading-row"><h2>Новый шаг адаптации</h2><button type="button" class="button-secondary" id="closeOnboardingForm">Закрыть</button></div>
            <div class="hr-form-grid">
                <label>Сотрудник<select name="employeeId" required>${employees.map((employee) => `<option value="${escapeHtml(employee.id)}">${escapeHtml(employee.name)} · ${escapeHtml(employee.department || 'Без отдела')}</option>`).join('')}</select></label>
                <label>Срок выполнения<input name="dueDate" type="date"></label>
                <label>Название шага<input name="title" required placeholder="Например, познакомиться с командой"></label>
            </div>
            <label>Описание<textarea name="description" rows="3" placeholder="Ответственный, инструкции, материалы"></textarea></label>
            ${employees.length ? '<button type="submit">Добавить в чек-лист</button>' : '<p class="empty-state">Нет сотрудников, которым можно назначить адаптацию.</p>'}
            <p id="onboardingFormMessage" role="alert"></p>
        </form>`;
    document.querySelector('#closeOnboardingForm').addEventListener('click', () => { slot.innerHTML = ''; });
    document.querySelector('#onboardingForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
            await apiRequest('/hr/onboarding', {
                method: 'POST',
                body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
            });
            loadOnboarding(content);
        } catch (error) { document.querySelector('#onboardingFormMessage').textContent = error.message; }
    });
}

async function loadPrivacySettings(content) {
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">DATA GOVERNANCE</p><h1>Данные и доступ</h1><p class="overview-greeting">Сроки хранения и аудит доступа к персональным данным.</p></div></div>
        <div id="privacySettings"><p>Загрузка настроек...</p></div>`;
    try {
        const { settings, expiredCount } = await apiRequest('/hr/settings');
        document.querySelector('#privacySettings').innerHTML = `
            <section class="dashboard-card privacy-settings-card">
                <div class="privacy-settings-intro"><span class="privacy-icon">◈</span><div><h2>Срок хранения кандидатов</h2><p>Для кандидатов со статусом «Отказ» после выбранного срока персональные поля будут обезличены. История этапов и факт отклика останутся в системе без ссылки на резюме.</p></div></div>
                <form id="privacySettingsForm" class="privacy-settings-form">
                    <label>Срок хранения, дней<input name="candidateRetentionDays" type="number" min="30" max="3650" value="${settings.candidateRetentionDays}" required></label>
                    <label class="privacy-toggle"><input name="autoAnonymize" type="checkbox" ${settings.autoAnonymize ? 'checked' : ''}><span>Автоматически обезличивать просроченные профили</span></label>
                    <button type="submit">Сохранить политику</button>
                    <p id="privacySettingsMessage" role="status"></p>
                </form>
                <div class="retention-run-row"><span><strong>${expiredCount}</strong> профилей с истёкшим сроком ожидают обезличивания.</span><button type="button" class="button-secondary" id="runRetentionNow">Выполнить проверку сейчас</button></div>
            </section>
            <section class="dashboard-card privacy-audit-card">
                <p class="eyebrow">ПЕРСОНАЛЬНЫЕ ДАННЫЕ</p><h2>Доступ и аудит</h2>
                <ul>
                    <li>Кандидаты, резюме и их экспорт доступны только рекрутинговым ролям.</li>
                    <li>Руководитель отдела видит заявки и чек-листы только своего отдела.</li>
                    <li>Просмотр списков кандидатов, изменение этапов и экспорт фиксируются в журнале HR.</li>
                    <li>При обезличивании HR Flow сохраняет только технический идентификатор отклика, чтобы повторная синхронизация HH не восстановила удалённые личные данные.</li>
                </ul>
            </section>`;
        document.querySelector('#privacySettingsForm').addEventListener('submit', async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            try {
                await apiRequest('/hr/settings', {
                    method: 'PATCH',
                    body: JSON.stringify({
                        candidateRetentionDays: Number(form.elements.candidateRetentionDays.value),
                        autoAnonymize: form.elements.autoAnonymize.checked,
                    }),
                });
                await loadPrivacySettings(content);
            } catch (error) {
                document.querySelector('#privacySettingsMessage').textContent = error.message;
            }
        });
        document.querySelector('#runRetentionNow').addEventListener('click', async () => {
            if (!confirm('Обезличить отклонённые профили, срок хранения которых уже истёк?')) return;
            try {
                const result = await apiRequest('/hr/settings/run-retention', { method: 'POST' });
                alert(`Обезличено профилей: ${result.anonymized}`);
                loadPrivacySettings(content);
            } catch (error) { alert(error.message); }
        });
    } catch (error) {
        document.querySelector('#privacySettings').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function loadEmployees(content) {
    const canManageTeam = ['ADMIN', 'HR_MANAGER'].includes(currentUser.role);
    content.innerHTML = `
        <div class="page-heading"><div><p class="eyebrow">Команда</p><h1>Сотрудники</h1></div></div>
        <p class="page-description">Карточки команды, отделы и дата начала работы.</p>
        ${canManageTeam ? `<details class="dashboard-card invite-panel">
            <summary>Пригласить сотрудника</summary>
            <form id="inviteEmployeeForm">
                <label>Имя<input name="name" required></label>
                <label>Email<input name="email" type="email" required></label>
                <label>Должность<input name="position" list="positionList" value="Сотрудник" required></label>
                <label>Отдел<input name="department" placeholder="Например, Разработка"></label>
                <label>Системная роль<select name="role"><option value="EMPLOYEE">Сотрудник</option><option value="RECRUITER">Рекрутер</option><option value="DEPARTMENT_MANAGER">Руководитель отдела</option><option value="HR_MANAGER">HR-менеджер</option></select></label>
                <label>Дата начала<input name="startDate" type="date"></label>
                <label>Шаблон адаптации<select name="onboardingTemplateId"><option value="">Автоматически (по роли и отделу)</option></select></label>
                <datalist id="positionList">${positionOptions.map((position) => `<option value="${position}">`).join('')}</datalist>
                <button type="submit">Создать приглашение</button>
                <p id="inviteResult" role="status"></p>
            </form>
        </details>` : ''}
        <div class="entity-grid" id="employeesContainer"><p>Загрузка сотрудников...</p></div>`;
    document.querySelector('#inviteEmployeeForm')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        try {
            const result = await apiRequest('/users', {
                method: 'POST',
                body: JSON.stringify({
                    name: form.elements.name.value.trim(),
                    email: form.elements.email.value.trim(),
                    position: form.elements.position.value.trim(),
                    department: form.elements.department.value.trim(),
                    role: form.elements.role.value,
                    startDate: form.elements.startDate.value || null,
                    onboardingTemplateId: form.elements.onboardingTemplateId.value || null,
                }),
            });
            await loadEmployees(content);
            const resultBox = document.querySelector('#inviteResult');
            resultBox.innerHTML = `Сотрудник ${escapeHtml(result.employee.name)} создан. Чек-лист адаптации: ${result.onboardingItemCount || 0} шагов по шаблону «${escapeHtml(result.onboardingTemplate || 'не выбран')}».<br>Временный пароль (показывается один раз): <code>${escapeHtml(result.temporaryPassword)}</code>`;
        } catch (error) {
            document.querySelector('#inviteResult').textContent = error.message;
        }
    });
    try {
        const { employees } = await apiRequest('/users');
        if (canManageTeam) {
            const { templates } = await apiRequest('/hr/onboarding/templates');
            const templateSelect = document.querySelector('#inviteEmployeeForm [name="onboardingTemplateId"]');
            templates.filter((template) => template.active).forEach((template) => {
                templateSelect.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}${template.isDefault ? ' · основной' : ''}</option>`);
            });
        }
        const container = document.querySelector('#employeesContainer');
        if (!employees.length) {
            container.innerHTML = '<div class="empty-state">Сотрудников пока нет.</div>';
            return;
        }
        container.innerHTML = employees.map((employee) => `
            <article class="dashboard-card entity-card employee-card">
                <span class="employee-avatar">${escapeHtml(employee.name.trim().charAt(0).toUpperCase())}</span>
                <h3>${escapeHtml(employee.name)}</h3>
                <p>${escapeHtml(roleName(employee.role))} · ${escapeHtml(employee.position || 'Сотрудник')}</p>
                <p>${escapeHtml(employee.department || 'Отдел не указан')}</p>
                <p>${escapeHtml(employee.email)}</p>
                ${canManageTeam ? `<form class="position-form" data-id="${escapeHtml(employee.id)}">
                    <label>Должность<input name="position" list="positionList" value="${escapeHtml(employee.position || 'Сотрудник')}" required></label>
                    <label>Отдел<input name="department" value="${escapeHtml(employee.department || '')}"></label>
                    <label>Системная роль<select name="role">
                        ${[['EMPLOYEE','Сотрудник'],['RECRUITER','Рекрутер'],['DEPARTMENT_MANAGER','Руководитель отдела'],['HR_MANAGER','HR-менеджер']].map(([value,label]) => `<option value="${value}" ${employee.role === value ? 'selected' : ''}>${label}</option>`).join('')}
                    </select></label>
                    <label>Дата начала<input name="startDate" type="date" value="${employee.startDate ? new Date(employee.startDate).toISOString().slice(0, 10) : ''}"></label>
                    <datalist id="positionList">${positionOptions.map((position) => `<option value="${position}">`).join('')}</datalist>
                    <button type="submit">Сохранить профиль</button>
                </form>` : ''}
            </article>`).join('');
        container.querySelectorAll('.position-form').forEach((form) => {
            form.addEventListener('submit', async (event) => {
                event.preventDefault();
                try {
                    await apiRequest(`/users/${form.dataset.id}/position`, {
                        method: 'PATCH',
                        body: JSON.stringify({
                            position: form.elements.position.value.trim(),
                            department: form.elements.department.value.trim() || null,
                            role: form.elements.role.value,
                            startDate: form.elements.startDate.value || null,
                        }),
                    });
                    loadEmployees(content);
                } catch (error) {
                    alert(error.message);
                }
            });
        });
    } catch (error) {
        document.querySelector('#employeesContainer').innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    }
}

async function checkAuth() {
    if (!localStorage.getItem('token')) {
        renderLogin();
        return;
    }
    try {
        currentUser = await getCurrentUser();
        renderDashboard();
    } catch {
        logout();
        renderLogin();
    }
}

checkAuth();
