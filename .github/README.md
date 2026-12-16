# GitHub Actions

Workflow [`workflows/tests.yml`](./workflows/tests.yml) запускается при push и pull request.

Он выполняет:

1. Backend: установка Python 3.12 и `backend/requirements-dev.txt`, pytest с отчётом покрытия и порогом не ниже 80%.
2. Frontend: установка Node.js 20, `npm ci`, тесты с V8 coverage и порогом строк 80%, затем `npm run build`.

Порог frontend задаётся в `frontend/vitest.config.ts`. При добавлении нового шага синхронно обновляйте этот документ и проверяйте его в workflow.
