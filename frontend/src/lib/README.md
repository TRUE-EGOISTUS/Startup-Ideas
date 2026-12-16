# `frontend/src/lib`

- `api.ts` создаёт общий Axios client с `withCredentials: true`. `VITE_API_BASE_URL` задаёт адрес backend; если переменная отсутствует, используется `http://localhost:8000`. Здесь же находится helper для публичного профиля и преобразование данных в form-urlencoded.
- `chatAttachments.ts` содержит общий helper загрузки вложения сообщения в чате. Он используется обоими чатами и проверяется в `chatAttachments.test.ts`.

Для новых HTTP-запросов используй общий `api`, а не создавай отдельный Axios client: это сохраняет единые настройки base URL и cookie.
