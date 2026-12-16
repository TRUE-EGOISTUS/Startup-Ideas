# Frontend

Клиентское приложение на React и TypeScript. Сборка и dev-сервер работают через Vite; интерфейс использует Ant Design, маршрутизацию React Router и Zustand для глобального состояния.

## Запуск

Требуется Node.js 20 или совместимая более новая LTS-версия.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Vite слушает порт `3000`. Backend должен быть доступен на `http://localhost:8000`.

API base URL задаётся переменной `VITE_API_BASE_URL`. Если она не указана, frontend использует `http://localhost:8000`. Для локальной настройки можно создать `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

## Проверки и сборка

```powershell
npm test
npm run test:coverage
npm run build
```

`npm run test:coverage` запускает Vitest с V8 coverage и требует минимум 80% покрытия строк. `npm run build` сначала выполняет TypeScript build, затем создаёт production bundle в `dist/`. `npm run preview` локально показывает уже собранный bundle.

## Структура

- [`src/`](./src/README.md) — приложение, страницы, маршруты, компоненты и тесты.
- `public/` — статические ресурсы, доступные от корня сайта; например, используемый приложением `Junion.svg`.
- `landing/` — отдельная статическая HTML/CSS-страница, не являющаяся маршрутом React SPA; см. [`landing/README.md`](./landing/README.md).
- `package.json` и `package-lock.json` — зависимости и команды. Для установки в CI используется `npm ci`.
- `vite.config.ts` — dev server и React plugin.
- `vitest.config.ts` — jsdom, общий setup, ограничения параллельности и coverage threshold.

Стандартный запуск Vite не запускает API и не поднимает PostgreSQL. Полная инструкция приведена в корневом [README](../README.md).
