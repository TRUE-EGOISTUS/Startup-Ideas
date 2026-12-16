# `frontend/src/test`

`setup.ts` подключает `@testing-library/jest-dom`, автоматически очищает DOM после теста и задаёт `matchMedia`, который нужен компонентам Ant Design в jsdom.

Файл подключается из `vitest.config.ts`. Общие моки API и сценарные данные лучше оставлять в соответствующих тестах, чтобы тесты не зависели друг от друга.

Полные команды: `npm test` и `npm run test:coverage` из каталога `frontend/`.
