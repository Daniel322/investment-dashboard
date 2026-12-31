# AGENTS.md

NestJS 11 + TypeScript REST-сервис: собирает цены инвестиционных активов из Bybit и Т-Инвестиций в PostgreSQL.
`README.md` — нетронутый шаблон NestJS; назначение модулей описывают комментарии в коде (они по-русски).

## Команды

- Все команды запускать из корня репозитория: `.env` читается относительно текущей директории.
- Тесты: `npm test` (все, без базы и сети); один файл или тест — `npx jest src/modules/infrastructure/bybit/infrastructure/services/bybit.service.spec.ts -t getBalance`.
- Проверка типов: `npx tsc --noEmit -p tsconfig.json` — отдельного скрипта нет; проверяются `src/` и `test/`.
- Проверка стиля без записи: `npx eslint "{src,apps,libs,test}/**/*.ts"` и `npx prettier --check "src/**/*.ts" "test/**/*.ts"`. `npm run lint` (содержит `--fix`) и `npm run format` переписывают файлы.
- Запуск: `npm run migrate:up`, затем `npm run start:dev` (или `npm run build` и `npm run start:prod`; nest CLI переписывает алиасы в относительные пути). При старте сервис проверяет связь с PostgreSQL, Bybit и Т-Инвестициями и падает при неверных учётных данных.
- Переменные окружения: список и обязательность — zod-схема в `src/modules/infrastructure/config/config.ts`; файла-примера нет.
- Миграции — рукописный SQL в `migrations/`: `npm run migrate:create -- <name>` создаёт файл с маркерами `-- Up Migration` и `-- Down Migration`, `npm run migrate:up` / `npm run migrate:down` применяют и откатывают. При старте миграции не выполняются.
- `npm run test:e2e` не работает (остаток шаблона плюс ESM `@nestjs/config` в Jest): e2e-покрытия нет.

## Структура

- `src/modules/`: `domain` (asset, portfolio, event), `application` (scheduler, investment-providers, positions-sync), `infrastructure` (bybit, t-investments, database, config); общее — `src/common`. Между модулями — алиасы `@common/`, `@domain/`, `@application/`, `@infrastructure/`; новый алиас дублируется в `moduleNameMapper` jest в `package.json`.
- Внедрение зависимостей — по токену: `Symbol('I…')` и провайдер `{ provide, useExisting: Класс }` в файле `*.provider.ts` или `*.interface.ts`; модуль регистрирует класс и провайдер, экспортирует токен.
- База — `pg` без ORM: SQL строками в репозиториях, соединение — глобальный токен `IDatabaseConnection`.
- Обращение к чужому модулю — через обработчик `CommandHandler` / `QueryHandler` с `handle(context, …)`.

## Правила кода

- Сбои возвращаются, а не бросаются: сервисы, обработчики и репозитории отдают `Result<T, Error>` (`Result.success` / `Result.fail`), вызывающий проверяет `isExceptional()`. Исключение — признак бага: `Retry` и `Transactional` пробрасывают его наружу.
- Ошибка наследует `AppError(message, retriable)`; `retriable=true` — только у сбоев, которые проходят сами. `Retry` повторяет лишь их.
- Первым параметром идёт `IContext`; `Context(requestId)` создаётся на входе (контроллер — из заголовка `x-request-id`, тик крона, слушатель события).
- `@Transactional()` открывает транзакцию в контексте и требует поле `database` в классе, контекст первым аргументом и возврат `Result`; вложенный вызов с тем же контекстом идёт в уже открытой транзакции.
- Деньги — `Price`: USD в целых долях 1e-8 USD (восемь знаков после запятой), `Price.fromDecimal(string)` возвращает `Result`. В базе `assets.price` — bigint в единицах 1e-8 USD, `assets.rate` — проценты с дробью.
- Событие: `IEventPublisher.publish` пишет строку в таблицу `events`, затем вызывает in-process слушателей `@OnEvent`. Слушатель срабатывает до COMMIT, если событие опубликовано в транзакции; его сбой только логируется.
- Контроллер: исключительный результат → `InternalServerErrorException`, неверный ввод → `BadRequestException`. Маршруты: `api/v1/assets`, `api/v1/mod/<провайдер>`, `api/v1/portfolios`. Исключение — `PATCH api/v1/assets/:id/price` (ручная установка цены): единственный маршрут ассетов, где «не найдено» переводится в 404 через `toHttpException`.
- Событие `asset.price-updated` несёт `source`: `adapter` у крона, `manual` у ручной установки; поле обязательное. Крон перезаписывает ручную цену, как только снова получает рыночную; история — источник истины.
- Исключительный результат контроллера портфелей переводится через `toHttpException`: `NotFoundError` даёт 404, `ConflictError` — 409, остальное — 500 с текстом ошибки. Контроллеры ассетов и провайдеров остаются на прежнем правиле: их «не найдено» — по-прежнему 500.
- Балансы: дерево `portfolios` (`parent_id`, у корня `null`). Создание, изменение и удаление берут рекомендательную блокировку `lockTree` первой инструкцией транзакции — изменения идут по очереди, поэтому проверки «нет дочерних» и «родитель не потомок» не устаревают. Удалить можно только баланс без дочерних, каскада нет; перенос под себя или потомка даёт 409. Переименование и перенос в `events` не пишутся — только `portfolio.created` и `portfolio.deleted`.
- Привязка баланса к источнику позиций: `position_source` (`null` — ручной, `bybit`, `tinvest`), `account_id` (обязателен для `tinvest`), флаги `auto_add` (по умолчанию `true`) и `auto_delete` (`false`). PATCH понимает: поле отсутствует — не трогать, `positionSource: null` — отвязать и сбросить счёт; `accountId` без `positionSource` и `tinvest` без `accountId` — 400. Ограничение сочетаний дублирует CHECK в миграции `portfolio-position-source`. Существующие балансы остаются ручными.
- Элементы баланса: маршрут `api/v1/portfolios/:portfolioId/items`. Количество — `Quantity`, десятичная строка без хвостовых нулей; в базе `numeric(36,18)`. Пара «баланс, ассет» уникальна: нарушение уникальности (`isUniqueViolation`, SQLSTATE 23505) превращается в `ConflictError` (409). Цена события — целые единицы 1e-8 USD: из запроса (`user`) или рыночная из `assets.price` (`market`, при PATCH — всегда она). Удаление элемента стирает его прежние события из `events` и пишет `portfolio-item.deleted`; удаление баланса делает то же для каждого элемента каскадом, `portfolio.deleted` — последним.
- Синхронизация позиций: крон `sync-positions` (раз в 5 минут, UTC) и ручной `POST api/v1/portfolios/:portfolioId/sync` (404/409/500 через `toHttpException`) идут через `SyncPortfolioCommandHandler` модуля `positions-sync`. Он сверяет привязанный баланс с его источником: создаёт недостающий ассет с ценой 0 и элемент (`auto_add`), обновляет количества, удаляет исчезнувшие элементы (`auto_delete`) или оставляет их; равное количество (`2` и `2.000`) не трогает. Отчёт — `created`/`updated`/`deleted`/`left`/`withoutAsset`/`failed`; сбой одной записи не мешает остальным. Изменения неотличимы от ручных, события изменений — следующая итерация. Токены обработчиков элементов экспортирует модуль балансов, `ISyncPortfolioCommandHandler` — модуль `positions-sync`.
- Источники позиций (`PositionSource` в модуле investment-providers): реестр по имени, дубликат роняет старт. `bybit` — монеты счетов Funding/Unified/Earn/CopyTrading из `getPositions`, тип `crypto`, счёт не нужен. `tinvest` — портфель счёта: акции и ETF (`stock`), облигации (слаг — ISIN), золото `GLDRUB_TOM` (`gold`); валютные пары портфеля пропускаются (наличные берутся из денежного блока счёта — записи `cash`), фьючерсы и прочее попадают в `failed`. Тикер достаётся по FIGI через `getInstrument`. Отладочные ручки: `api/v1/mod/bybit/positions`, `api/v1/mod/t-investments/accounts`, `api/v1/mod/t-investments/positions/:accountId`.
- Общий баланс: `GET /api/v1/portfolios/balances` — дерево балансов с итогами, общий итог и `unpriced_items`. Стоимость элемента — `Quantity` × `assets.price`; правило «цена 0 — цены нет»: такой элемент не входит в итоги, попадает в `unpriced_items` и счётчик `unpriced` узла. Нечитаемое количество элемента — ошибка запроса. `prices_updated_at` узла — самое старое время обновления цены среди его элементов, `null`, если цен нет. Маршрут объявлен раньше `:id`.
- Комментарии — по-русски; идентификаторы, логи и сообщения ошибок — по-английски.
- Импорты: в пределах своей папки — относительные `./x`; в любую другую папку — алиасы `@common/`, `@domain/`, `@application/`, `@infrastructure/`.

## Цены

- Поток: кроны `update-crypto-prices`, `update-stock-prices`, `update-bond-prices` и `update-cash-prices` (раз в 5 минут, UTC; общий тик — в базовом классе `update-asset-prices.cron.ts`) → `UpdateAssetPricesCommandHandler` → адаптер по `EAssetType` → событие `asset.price-updated` → обновление `assets.price`. Расписание обновляет `Crypto`, `Stock`, `Bond` и `Cash`; у `Gold` адаптер есть, но джобы для него пока нет — цена золота по расписанию не обновляется.
- Адаптеры (`IAssetPriceAdapter`), по одному на тип: Bybit — `Crypto` (спот-пара `<SLUG>USDT`), Т-Инвестиции — `Stock`, `Gold`, `Bond` и `Cash`. Типа `Usd` больше нет: наличные — ассеты `cash` со слагом валюты (`usd`, `eur`, `rub`). Адаптер Т-Инвестиций запрашивает курс доллара один раз на контекст, поэтому тик обходится в N + 1 запрос. Облигации: слаг — ISIN в нижнем регистре, котировка идёт в процентах от номинала и умножается на номинал из `BondBy` (запрашивается на каждой цене, без кэша), цена — чистая, без НКД; инструмент ищется в TQCB, у ОФЗ — TQOB, валюта в поиске пустая и берётся из `BondBy`; FIGI найденного инструмента держится в памяти до перезапуска. Наличные: цена — курс к доллару, `usd` всегда 1 без запросов, `rub` — единица на курс доллара, `eur` — курс евро (EUR000UTSTOM, запасной EUR_RUB__TOM) на курс доллара; курсы кэшируются на один проход. USD-итог Bybit (`api/v1/mod/bybit/balance`) складывает equity тех же четырёх счетов; монеты в нём — количества (`coins[].quantity`), не долларовая стоимость.
- Валюта ответа: `GET /api/v1/assets/list` и `/search` принимают `currency` (usd по умолчанию, eur, rub; неизвестное значение — 400) и отдают цену каждого ассета в этой валюте плюс поле `currency` с её кодом. Курс — цена ассета наличных с тем же слагом (`ExchangeRates` в модуле asset), пересчёт — деление долларовой цены на него, точное частное (20 значащих цифр). Сортировка остаётся по долларовой цене. Создание ассета — всегда в usd. Наличные usd/eur/rub заводятся сид-миграцией `cash-assets-seed`.
- Новый источник цены: адаптер в модуле провайдера с экспортированным токеном, токен — в `inject` файла `asset-price-adapters.provider.ts`, модуль — в импорт `InvestmentProvidersModule`. Второй адаптер на тот же тип роняет приложение при старте.
- T-Invest API подписан корнем Минцифры: `trustRussianRootCa()` добавляет его в доверие всего процесса и требует Node.js 24.5+.

## Тесты

- Классы создаются напрямую с рукописными фейками, SDK подменяются `jest.mock` (`bybit-api`, `pg`); HTTP-слой проверяется в `*.controller.http.spec.ts` через Nest `Test` и supertest.
- `@nestjs/config` — ESM и не загружается в Jest: в спеке, чей граф импортов доходит до него, нужен `jest.mock('@nestjs/config', () => ({ ConfigService: class {} }))`.
