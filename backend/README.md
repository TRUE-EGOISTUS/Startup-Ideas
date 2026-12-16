# Backend

Backend — HTTP API на FastAPI. Использует SQLAlchemy для доступа к PostgreSQL, Alembic для миграций, Pydantic Settings для конфигурации и WebSocket для чатов.

## Структура

- [`app/`](./app/README.md) — точка входа, API-модули, модели, схемы и настройки.
- [`migrations/`](./migrations/README) — история изменений схемы базы данных.
- [`tests/`](./tests/README.md) — API- и workflow-тесты на pytest.
- `static/` — публичные файлы и загруженные изображения; правила описаны в [`static/README.md`](./static/README.md).
- `requirements.txt` — runtime-зависимости; `requirements-dev.txt` — тестовые зависимости.

## Локальный запуск через Docker

Рекомендуемый способ поднять полный локальный backend — из корня репозитория:

```powershell
Copy-Item .env.example .env
# Отредактируйте .env: замените шаблонные пароли и SECRET_KEY.
docker compose up --build
```

Compose запускает PostgreSQL, backend и Mailpit. При старте backend выполняет `alembic upgrade head`, после чего запускает Uvicorn на порту `8000`. Frontend поднимается отдельно из каталога `frontend/`.

- Проверка доступности API: `http://localhost:8000/health`
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- Mailpit: `http://localhost:8025`

## Переменные окружения

Настройки читаются из окружения и файла `.env` относительно текущего рабочего каталога. Compose передаёт `DATABASE_URL` контейнеру backend; SMTP-настройки направляют почту в Mailpit.

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | Строка подключения SQLAlchemy к PostgreSQL. |
| `SECRET_KEY` | Секрет для подписания токенов; должен быть уникальным и закрытым. |
| `ALGORITHM` | Алгоритм подписи токенов, например `HS256`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Срок жизни access-токена. |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Срок жизни refresh-токена. |
| `COOKIE_SECURE` | Устанавливает secure-флаг cookie; для production за HTTPS включить. |
| `SMTP_HOST`, `SMTP_PORT` | SMTP-сервер и порт. |
| `SMTP_USER`, `SMTP_PASSWORD` | Учётные данные SMTP, если они нужны серверу. |
| `SMTP_FROM_EMAIL` | Адрес отправителя писем. |
| `FRONTEND_URL` | Базовый URL frontend для ссылок в письмах. |

Шаблон значений находится в корневом [`.env.example`](../.env.example). Не используйте его демонстрационные секреты для реального окружения и не коммитьте `.env`.

## Тесты

Из каталога `backend/`:

```powershell
python -m pip install -r requirements-dev.txt
$env:DATABASE_URL = "sqlite://"
$env:SECRET_KEY = "local-test-only-secret"
$env:ALGORITHM = "HS256"
$env:ACCESS_TOKEN_EXPIRE_MINUTES = "15"
$env:REFRESH_TOKEN_EXPIRE_DAYS = "7"
python -m pytest --cov=app --cov-report=term-missing
```

Для bash перед pytest задайте те же переменные через `export`. Тестовые fixtures создают отдельную SQLite in-memory базу. CI требует минимум 80% покрытия backend-кода. Подробнее: [`tests/README.md`](./tests/README.md).

## Миграции

Миграции применяются автоматически при запуске Docker-контейнера. Для ручных команд см. [`migrations/README`](./migrations/README).

Сервис периодически переводит просроченные открытые задачи в закрытое состояние. История задач, решений и сообщений сохраняется. Ограничение БД не допускает более одного суперпользователя.
