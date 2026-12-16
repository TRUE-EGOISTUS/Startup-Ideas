# `backend/tests`

Pytest-тесты проверяют backend API, авторизацию, ограничения доступа, бизнес-workflows задач и идей, чаты, уведомления и административные действия.

## Запуск

Из каталога `backend/` после установки `requirements-dev.txt`:

```powershell
$env:DATABASE_URL = "sqlite://"
$env:SECRET_KEY = "local-test-only-secret"
$env:ALGORITHM = "HS256"
$env:ACCESS_TOKEN_EXPIRE_MINUTES = "15"
$env:REFRESH_TOKEN_EXPIRE_DAYS = "7"
python -m pytest
```

Полный прогон с отчётом покрытия:

```powershell
python -m pytest --cov=app --cov-report=term-missing
```

Для bash вместо `$env:NAME = "..."` используется `export NAME="..."`. CI запускает pytest с порогом `--cov-fail-under=80`.

## Fixtures и изоляция

Общие fixtures находятся в `conftest.py`:

- `db_session` создаёт SQLite in-memory БД на тест и удаляет её после завершения;
- `client` подменяет DB dependency FastAPI тестовой сессией;
- `user_factory` создаёт пользователя вместе с профилем соответствующей роли;
- `authenticate` устанавливает тестовый access-token в cookie.

Тесты должны быть независимыми, использовать эти fixtures и не обращаться к внешним SMTP/API-сервисам или рабочей базе данных. Новые тестовые модули именуются `test_*.py`.
