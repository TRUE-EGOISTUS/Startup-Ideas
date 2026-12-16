# Startup Ideas

Платформа для публикации идей, поиска участников в команду и совместной работы над задачами и проектами. В репозитории находятся React-приложение, FastAPI API, миграции PostgreSQL и автоматические тесты.

## Основные части проекта

- **Backend** — FastAPI, SQLAlchemy и PostgreSQL. Отвечает за пользователей, авторизацию, задачи, идеи, проекты, чаты и уведомления.
- **Frontend** — React, TypeScript, Vite, Ant Design и Zustand.
- **Docker Compose** — локально запускает PostgreSQL, API и Mailpit. Frontend запускается отдельно через Vite.
- **GitHub Actions** — проверяет backend и frontend при push и pull request.

Возможности включают классические и открытые задачи, отклики и отправку решений, идеи и команды проектов, профили, модерацию компаний, уведомления и чаты в реальном времени.

## Быстрый запуск

Нужны Docker Compose и Node.js 20 или совместимая более новая LTS-версия.

1. Создайте локальный файл окружения из шаблона и замените демонстрационные пароли и секреты:

   ```powershell
   Copy-Item .env.example .env
   ```

   Не добавляйте `.env` в Git. Для production необходимо задать собственный сильный `SECRET_KEY`, безопасные учётные данные базы данных и включить secure cookies за HTTPS.

2. Запустите базу данных, backend и почтовый эмулятор:

   ```powershell
   docker compose up --build
   ```

   При запуске backend применяет Alembic-миграции. API доступно по адресу `http://localhost:8000`, интерактивная документация — `http://localhost:8000/docs`, Mailpit — `http://localhost:8025`.

3. В отдельном терминале установите frontend-зависимости и запустите Vite:

   ```powershell
   Set-Location frontend
   npm ci
   npm run dev
   ```

   Приложение откроется на `http://localhost:3000`. По умолчанию API-клиент обращается к `http://localhost:8000`; при необходимости задайте `VITE_API_BASE_URL` в `frontend/.env`.

Остановка сервисов без удаления данных PostgreSQL:

```powershell
docker compose down
```

## Проверки

Frontend:

```powershell
Set-Location frontend
npm test
npm run test:coverage
npm run build
```

Backend: установка зависимостей, необходимые переменные окружения и запуск pytest описаны в [backend/README.md](./backend/README.md) и [backend/tests/README.md](./backend/tests/README.md).

CI запускает backend-тесты с порогом покрытия 80%, frontend-тесты с порогом покрытия строк 80% и production build. Подробности — в [.github/README.md](./.github/README.md).

## Навигация по документации

- [Backend: устройство и локальный запуск](./backend/README.md)
- [Backend: модули приложения](./backend/app/README.md)
- [Backend: тесты](./backend/tests/README.md)
- [Backend: миграции БД](./backend/migrations/README)
- [Backend: публичные статические файлы и загрузки](./backend/static/README.md)
- [Frontend: запуск, тесты и сборка](./frontend/README.md)
- [Frontend: исходный код](./frontend/src/README.md)
- [Страницы приложения](./frontend/src/pages/README.md)
- [Маршрутные ограничения](./frontend/src/components/README.md)
- [Общий layout](./frontend/src/layout/README.md)
- [API-клиент и вложения чатов](./frontend/src/lib/README.md)
- [Глобальное состояние](./frontend/src/store/README.md)
- [Общие настройки тестов](./frontend/src/test/README.md)
- [Статическая landing-страница](./frontend/landing/README.md)
- [CI workflow](./.github/README.md)

Корневой каталог `static/` сохранён для совместимости; текущий backend обслуживает файлы из `backend/static/`. Описание общей идеи проекта находится в [Описание идеи.md](./Описание%20идеи.md).
