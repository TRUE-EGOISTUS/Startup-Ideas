# `frontend/src`

Исходный код SPA.

- `main.tsx` — React entry point, Ant Design ConfigProvider, тема и RouterProvider.
- `router.tsx` — маршруты, lazy-загрузка страниц и подключение guard-компонентов.
- `App.tsx` — отображает вложенный маршрут через `Outlet`.
- `pages/` — экранные страницы и пользовательские сценарии.
- `components/` — повторно используемые маршрутные guards.
- `layout/` — общая оболочка страниц, навигация и уведомления.
- `lib/` — API-клиент и функции для вложений чатов.
- `store/` — Zustand stores аутентификации и темы.
- `types.ts` — общие типы frontend-моделей.
- `index.css` и `pages/TaskChat.css` — глобальные и относящиеся к чату стили.
- `test/` — общая настройка Vitest/jsdom.

Тесты компонентов и страниц располагаются рядом с исходниками. Для запуска и сборки см. [`frontend/README.md`](../README.md).
