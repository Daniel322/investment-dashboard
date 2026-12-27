# План: модуль элементов портфеля

Источник: карточка TickTick «Модуль элементов портфеля» (проект Investment dashboard, колонка plan ready).
Статус дизайна: утверждён владельцем в карточке. Зависит от карточки «модуль портфеля» — её код на ветке portfolio-module (PR #1), поэтому ветка этой задачи строится от неё.

## Цель

Портфели создаются, переименовываются и удаляются, но состав у них пустой. Нужен элемент портфеля — ассет и его количество, — чтобы хранить, сколько денег лежит в каждом активе. Элементы добавляются и меняются только вручную, через API. Вместе с каждым изменением количества фиксируется цена: указанная пользователем или рыночная на момент внесения.

## Что строим

Хранение: таблица portfolio_items — id uuid, portfolio_id, asset_id, quantity numeric(36,18) больше нуля, created_at, updated_at.
- portfolio_id — ссылка на портфель: удаление портфеля удаляет его элементы (CASCADE).
- asset_id — ссылка на ассет: удалить ассет, пока он в портфеле, нельзя (RESTRICT).
- Пара (portfolio_id, asset_id) уникальна.

API — контроллер на api/v1/portfolios/:portfolioId/items. Правила те же, что у портфелей: контекст из x-request-id, список на /list, идентификаторы в пути проверяются как UUID.

- POST /api/v1/portfolios/:portfolioId/items — добавить элемент — 201 и элемент, 404 или 409
- GET /api/v1/portfolios/:portfolioId/items/list — элементы портфеля — 200 и массив или 404
- GET /api/v1/portfolios/:portfolioId/items/:id — получить элемент — 200 или 404
- PATCH /api/v1/portfolios/:portfolioId/items/:id — изменить количество — 200 или 404
- DELETE /api/v1/portfolios/:portfolioId/items/:id — удалить элемент — 204 или 404

- Тело добавления: assetId, quantity, необязательные price и purchasedAt. quantity — десятичная строка больше нуля; price — неотрицательная десятичная строка в USD; purchasedAt — дата и время в ISO 8601, не позже текущего момента.
- Тело изменения: quantity — только количество.
- Ответ — запись элемента: id, portfolio_id, asset_id, quantity (строкой, без хвостовых нулей: «0.500000000000000000» → «0.5»), created_at, updated_at.
- 404 — портфель, элемент или ассет не найден либо элемент не из портфеля в пути. 409 — ассет уже есть в портфеле.
- Зафиксированная цена в ответ не попадает: смотреть в events.

Цена в событии. При добавлении берётся price из запроса, иначе рыночная из assets.price. При изменении — всегда рыночная. Рядом пишется момент последнего обновления цены ассета.

События: type — portfolio-item, payload_id — id элемента, слушателей нет.

- portfolio-item.created: id, portfolio_id, asset_id, quantity_before («0»), quantity_after, quantity_delta (after − before), price, price_source («user»/«market»), price_updated_at, purchased_at (только если дата указана в запросе; иначе дата покупки — время события).
- portfolio-item.updated: id, portfolio_id, asset_id, quantity_before, quantity_after, quantity_delta, price, price_source («market»), price_updated_at.
- portfolio-item.deleted: id, portfolio_id, asset_id, quantity.

Количество в данных — десятичные строки; price — целые центы, как assets.price.

Удаление чистит историю. Вместе с элементом из events стираются все его прежние события, остаётся только portfolio-item.deleted. При удалении портфеля то же для каждого элемента; последним пишется portfolio.deleted.

Ошибки. 409 — нарушение уникальности пары «портфель, ассет» превращается в ConflictError вместо 500.

## Текущее состояние (что меняется)

- src/modules/domain/portfolio/ — модуль портфелей. Меняются portfolio.module.ts (новые провайдеры, импорт AssetModule) и обработчик удаления портфеля с его тестом (каскад элементов).
- src/modules/domain/asset/ — нужен только IAssetRepository (проверить ассет, взять цену). Не меняется.
- src/modules/domain/event/ — меняется репозиторий: добавляется deleteByPayload.
- src/modules/infrastructure/database/ — меняется только database.error.ts: помощник isUniqueViolation по коду 23505.
- src/common/value-objects/price.ts — образец для Quantity. Не меняется.
- src/common/errors/ — ConflictError и ветка 409 в toHttpException УЖЕ сделаны карточкой про портфели — не дублировать, только убедиться в тестах.
- migrations/ — одна миграция.

## Миграция (SQL)

```sql
-- Up Migration
CREATE TABLE "portfolio_items" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "portfolio_id" uuid NOT NULL,
  "asset_id" uuid NOT NULL,
  "quantity" numeric(36, 18) NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "id_portfolio_items_pk" PRIMARY KEY ("id"),
  CONSTRAINT "portfolio_items_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "portfolio_items_portfolio_asset_uq" UNIQUE ("portfolio_id", "asset_id"),
  CONSTRAINT "portfolio_items_portfolio_fk" FOREIGN KEY ("portfolio_id")
    REFERENCES "portfolios" ("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "portfolio_items_asset_fk" FOREIGN KEY ("asset_id")
    REFERENCES "assets" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "portfolio_items_asset_idx" ON "portfolio_items" ("asset_id");

CREATE INDEX "events_payload_idx" ON "events" ("payload_id", "created_at", "id");
CREATE INDEX "events_event_idx" ON "events" ("event", "created_at", "id");

-- Down Migration
DROP INDEX IF EXISTS "events_event_idx";
DROP INDEX IF EXISTS "events_payload_idx";
DROP TABLE IF EXISTS "portfolio_items";
```

Откат: npm run migrate:down 1 — обязательно с числом.

## Задачи

### Task 1: Миграция

Создать migrations/<timestamp>_portfolio-items.sql командой `npm run migrate:create -- portfolio-items`, наполнить SQL, применить `npm run migrate:up`.
- Expected: migrate:up применяет без ошибок.

### Task 2: Общие части

- src/common/value-objects/quantity.ts: Quantity — разбор десятичной строки, признак положительности, вычитание для дельты, вывод строкой без экспоненты и хвостовых нулей (по образцу price.ts).
- src/modules/infrastructure/database/database.error.ts: помощник isUniqueViolation по коду 23505.
- src/modules/domain/event/infrastructure/repositories/event.repository.ts (+ интерфейс + тест): метод deleteByPayload стирает события по payload_id.
- ConflictError и ветка 409 в toHttpException уже существуют с прошлого модуля — не дублировать; тесты уже есть.

### Task 3: Домен и хранение

В src/modules/domain/portfolio/:
- domain/portfolio-item.record.ts и domain/portfolio-item.model.ts: create, fromRecord, changeQuantity, toRecord.
- application/events/: portfolio-item-created.event.ts, portfolio-item-updated.event.ts, portfolio-item-deleted.event.ts.
- infrastructure/repositories/portfolio-item.repository.ts с интерфейсом, провайдером и запросами: save (как у ассетов: SELECT … FOR UPDATE, INSERT или UPDATE), findById, findByPortfolio, deleteById.
- В Nest пока ничего не зарегистрировано, поведение приложения прежнее.

### Task 4: Сценарии и HTTP

- Команды create-portfolio-item.cmd.ts, update-portfolio-item.cmd.ts, delete-portfolio-item.cmd.ts и их обработчики с провайдерами. Каждый в одной транзакции через @Transactional() и пишет своё событие.
  - Создание проверяет портфель и ассет (NotFoundError); цену берёт из запроса (user) или из записи ассета (market); нарушение уникальности → ConflictError; отказ до транзакции на неположительном количестве.
  - Изменение проверяет, что элемент из портфеля в пути, пишет прежнее количество, новое и дельту; цена всегда рыночная.
  - Удаление стирает строку, затем прежние события элемента, после чего пишет portfolio-item.deleted.
- Обработчик удаления портфеля: перед удалением читает элементы и для каждого стирает прежние события и пишет portfolio-item.deleted; portfolio.deleted — последним.
- Запросы get-portfolio-item и list-portfolio-items с обработчиками: портфель должен существовать, элемент ищется только внутри портфеля из пути.
- DTO create-portfolio-item.dto.ts и update-portfolio-item.dto.ts.
- infrastructure/controllers/portfolio-item.controller.ts на api/v1/portfolios/:portfolioId/items; маршрут list объявлен раньше :id; quantity в ответе — строкой без хвостовых нулей.
- portfolio.module.ts: новые провайдеры и импорт AssetModule.
- После задачи CRUD элементов работает по HTTP.

### Task 5: Проверка

npm run lint, npm test, npm run build, затем руками по HTTP:
- добавить элемент с ценой и датой и ещё один без них;
- прочитать списком и по id;
- поменять количество;
- удалить элемент — в events должно остаться одно portfolio-item.deleted;
- удалить портфель — элементы стёрты каскадом, у каждого по portfolio-item.deleted, последним portfolio.deleted;
- количество в ответах — строкой без хвостовых нулей.

## Тесты (обязательный список)

- quantity.spec.ts: разбор строки, отказ на пустой и нечисловой, положительность, вычитание, вывод без хвостовых нулей.
- database.error.spec.ts: распознавание кода 23505 (isUniqueViolation).
- event.repository.spec.ts: текст SQL и параметр удаления по payload_id, ошибка базы.
- События элемента: имя, type, payload_id, состав данных для каждого из трёх видов.
- portfolio-item.repository.spec.ts: текст SQL и параметры вставки, обновления под FOR UPDATE, чтения по id и по портфелю, удаления; порядок сортировки; ошибки базы.
- Обработчики команд: порядок «транзакция, запись, событие, коммит»; откат при ошибке записи или события; 404 по портфелю, элементу и ассету; 409 при повторном ассете; отказ до транзакции на неположительном количестве; цена из запроса против рыночной; purchased_at только когда указана; при удалении прежние события стёрты, после чего записан portfolio-item.deleted; при удалении портфеля — то же для каждого элемента.
- Обработчики запросов: элемент чужого портфеля и отсутствующий портфель дают 404.
- Контроллер: юнит (какой запрос уходит в обработчик, 400 на неверные количество/цену/дату, 404, 409, 500) и HTTP (пять маршрутов, коды 201/200/204, quantity строкой, не-UUID в пути даёт 400, items/list не попадает в items/:id).

## Риски (решены в карточке)

1. Удаление необратимо для истории: остаётся только portfolio-item.deleted.
2. Цена только в USD.
3. Рыночная цена — не цена сделки (крипта до 5 минут, акции по крону).
4. Поправку не отличить от покупки (PATCH всегда рыночная цена).
5. GET .../items/list объявить раньше GET .../items/:id — фиксирует HTTP-тест.
6. Количество — строка, фронт не должен прогонять через float.

## Вне рамок карточки

Автонаполнение из брокеров; стоимость портфеля и доходность; чтение истории через API; встраивание ассета в ответ элемента; цена и дата в PATCH.
