# `frontend/src/pages`

Страницы приложения. Маршруты объявлены в `../router.tsx`; компоненты загружаются через `React.lazy`. Разделение по файлам отражает основные пользовательские области:

- `Home`, `Tasks`, `TaskDetail`, `TasksCreate` — главная и сценарии задач.
- `Ideas`, `IdeaDetail`, `IdeasCreate` — идеи и отклики на них.
- `Projects`, `ProjectDetail` — проекты и состав команды.
- `TaskChat`, `ProjectChat` — чаты задач и проектов.
- `Profile` и `Profile*` — публичный профиль и настройки аккаунта.
- `Login`, `Register`, `VerifyEmail`, `AcceptModeratorInvitation` — вход и жизненный цикл учётной записи.
- `AdminCompanyVerifications` — модерация компаний и управление модераторами.
- `Notifications` — список уведомлений.
- `NotFound` — fallback-страница для неизвестного маршрута.

Тесты страниц находятся рядом (`*.test.tsx`). Сквозные сценарии именуются `*Workflows.test.tsx`.
