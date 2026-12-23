# HR Flow — клиент

Активная точка входа интерфейса — `src/main.js` (Vanilla JavaScript, ES-модули) со сборкой Vite. Стили находятся в `src/css/style.css`.

## Запуск

```bash
npm install
npm run dev
```

Клиент обращается к API по адресу `http://localhost:5000/api` (см. `src/js/api.js`). Если backend запущен на другом порту, измените `API_URL` в этом файле.

## Сборка и проверка

```bash
npm run lint
npm run build
```

Файлы `src/main.jsx`, `src/App.jsx`, `src/components/*` и `src/api/*` не используются текущей точкой входа из `index.html`.
