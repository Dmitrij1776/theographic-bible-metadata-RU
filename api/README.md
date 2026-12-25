# GraphQL API Theographic Bible Metadata

В этом каталоге находится GraphQL API проекта Theographic Bible Metadata. Функция Netlify предоставляет доступ к JSON-файлам из `../json`.

**Адрес исходного англоязычного API:** `https://theographic-api.netlify.app/api/graphql`. Для русских данных используйте развертывание этого форка или локальный обработчик. Публичный текст стихов отсутствует.

## Структура

- `netlify/functions/graphql.js`: схема, резолверы и обработчик бессерверной функции.
- `netlify.toml`: конфигурация сборки (копирует `../json` в пакет функции) и маршрут `/api/graphql`.
- `tests/graphql.test.js`: тесты API; адрес можно изменить переменной `API_URL`.

## Разработка

1. Установите зависимости: `npm ci`.
2. Запустите локальный сервер: `npm start`.
3. Откройте `http://localhost:8888/api/graphql`, чтобы использовать Apollo Sandbox.
4. Запустите тесты: `npm test`.

## Документация

См. [`../docs/api-documentation.md`](../docs/api-documentation.md).
