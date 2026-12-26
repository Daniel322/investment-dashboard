# План: модуль портфеля (балансы)

Источник: карточка TickTick «модуль портфеля» (проект Investment dashboard, колонка plan ready).
Статус дизайна: утверждён владельцем в карточке.

## Цель

В системе есть только справочник ассетов: активы заведены, их цены обновляют кроны, но негде
записать, сколько и чего держит пользователь. Нужен модуль баланса. «Баланс» здесь и дальше —
то, что в коде и API называется портфелем: таблица portfolios, класс Portfolio, маршрут
api/v1/portfolios.

Баланс можно завести под другим балансом. Так в одном месте собираются брокер и его счета,
биржи и её субсчета. Это дерево — основа цели MVP «смотреть все балансы и общий баланс по всем
инвестициям в одном месте»: карточка элементов наполнит балансы составом, общий баланс
посчитается по дереву.

По этой карточке баланс можно: создать (в том числе дочерний); переименовать; перенести под
другого родителя и в корень; удалить; прочитать списком и деревом.

## Текущее состояние (что переиспользуется и не меняется)

- src/modules/domain/asset/ — образец структуры: domain/asset.model.ts и asset.record.ts,
  репозиторий infrastructure/repositories/asset.repository.ts с save под блокировкой строки,
  обработчик application/command-handlers/create-asset.handler.ts (транзакция и событие),
  контроллер infrastructure/controllers/asset.controller.ts с DTO и HTTP-тестом
  asset.controller.http.spec.ts.
- src/modules/domain/event/ — Event, IEventPublisher, EventModule.
- src/modules/infrastructure/database/ — @Transactional(), IDatabaseConnection.
- src/common/errors/app.error.ts — база ошибок.
- migrations/1796331059181_init-schema.sql — расширение uuid-ossp уже создано.
- Крон по акциям update-stock-prices — балансов не касается.

Что меняется или добавляется: src/modules/domain/portfolio/ (новый модуль: модели, репозиторий,
обработчики, контроллер); src/common/errors/ (not-found.error.ts, conflict.error.ts,
to-http-exception.ts); src/modules/app.module.ts (регистрация PortfolioModule); AGENTS.md;
одна миграция. Таблицы assets и events, их API, кроны и переменные окружения не меняются.
Существующие контроллеры «не найдено» по-прежнему отдают как 500.

## Дизайн

Хранение: таблица portfolios — id uuid, name varchar(100), parent_id uuid NULL, created_at,
updated_at. parent_id — ссылка на родительский баланс, у корня NULL. Имена не уникальны.

Правила дерева:
- Баланс с дочерними может держать и собственные элементы.
- Итог баланса = его собственные элементы + итоги всех дочерних. Ничего не хранится.
- Удалить можно только баланс без дочерних. Каскада нет.
- Баланс можно перенести под любой другой баланс или в корень, кроме себя и своих потомков.
  Глубина не ограничена.

API — контроллер на api/v1/portfolios, контекст из x-request-id. Не-UUID в пути — 400.

- POST /api/v1/portfolios — создать баланс — 201 и баланс; 400; 404, если родитель не найден
- GET /api/v1/portfolios/list — все балансы плоским списком — 200 и массив
- GET /api/v1/portfolios/tree — дерево балансов — 200 и массив корней
- GET /api/v1/portfolios/:id — получить баланс — 200 или 404
- PATCH /api/v1/portfolios/:id — переименовать, перенести или и то и другое — 200 или 404
- DELETE /api/v1/portfolios/:id — удалить — 204 или 404

Договорённости:
- Тело создания: name — непустая строка до 100 знаков после обрезки пробелов. Необязательный
  parentId — UUID родителя; без него баланс становится корнем.
- Тело изменения: name и/или parentId, хотя бы одно, иначе 400. У parentId три значения: поля
  нет — родителя не трогать; null — сделать корнем; UUID — перенести под этот баланс.
- Ответ — запись баланса: id, name, parent_id, created_at, updated_at. В /tree добавлен
  children — массив таких же узлов; у баланса без дочерних он пустой.
- Порядок в /list и /tree один: корни по дате создания, за каждым балансом — его дочерние.
  /list — то же дерево, развёрнутое в массив: родитель всегда раньше дочерних.
- 400 — неверное имя, не-UUID в теле или пути, пустое тело PATCH.
- 404 — баланс или родитель не найден.
- 409 — удалить баланс с дочерними, перенести баланс под себя или под своего потомка.
- Остальное — 500.

События: portfolio.created и portfolio.deleted. Оба пишутся в events в той же транзакции, что
и запись баланса; type — portfolio, payload_id — id баланса, слушателей нет.
- portfolio.created — снимок созданной записи.
- portfolio.deleted — снимок удаляемой записи.
- Изменение имени и родителя в events не фиксируется.

Согласование изменений. Создание, изменение и удаление начинаются с рекомендательной блокировки
PostgreSQL pg_advisory_xact_lock на одну константу; она держится до COMMIT или ROLLBACK.
Изменения балансов идут по очереди, поэтому проверки «у баланса нет дочерних» и «родитель не
потомок» не устаревают между проверкой и записью, а репозиторий остаётся с общим save,
который перезаписывает всю запись. Чтение не блокируется.

Ошибки. Добавляются NotFoundError (404) и ConflictError (409); обе наследуют AppError,
неповторяемые. Общий помощник toHttpException: NotFoundError → 404, ConflictError → 409,
остальное — 500 с текстом ошибки.

## Миграция (SQL)

```sql
-- Up Migration
CREATE TABLE "portfolios" (
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "name" varchar(100) NOT NULL,
  "parent_id" uuid NULL,
  "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "id_portfolios_pk" PRIMARY KEY ("id"),
  CONSTRAINT "portfolios_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id"),
  CONSTRAINT "portfolios_parent_fk" FOREIGN KEY ("parent_id")
    REFERENCES "portfolios" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "portfolios_parent_idx" ON "portfolios" ("parent_id", "created_at", "id");

COMMENT ON COLUMN "portfolios"."parent_id" IS 'Parent balance; NULL for a root';

-- Down Migration
DROP TABLE IF EXISTS "portfolios";
```

Откат: npm run migrate:down 1 — обязательно с числом.

## Задачи

### Task 1: Миграция

Создать migrations/<timestamp>_portfolios.sql командой `npm run migrate:create -- portfolios`,
наполнить SQL из раздела «Миграция», применить через `npm run migrate:up`.

- Expected: файл создан с маркерами `-- Up Migration` / `-- Down Migration`; migrate:up
  применяет миграцию без ошибок (нужна запущенная PostgreSQL из .env).

### Task 2: Общие части ошибок

- src/common/errors/not-found.error.ts: NotFoundError (404, неповторяемая).
- src/common/errors/conflict.error.ts: ConflictError (409, неповторяемая).
- src/common/errors/to-http-exception.ts: toHttpException — NotFoundError → 404,
  ConflictError → 409, иначе 500 с текстом ошибки.
- Тесты: not-found.error.spec.ts, conflict.error.spec.ts (тип ошибки, неповторяемость),
  to-http-exception.spec.ts (404, 409, 500 с текстом ошибки). TDD: тесты сначала.

### Task 3: Домен, события, дерево, репозиторий

В src/modules/domain/portfolio/:
- domain/portfolio.record.ts и domain/portfolio.model.ts: Portfolio — create, fromRecord,
  rename, moveTo, toRecord; rename и moveTo обновляют updated_at.
- application/events/: portfolio-created.event.ts и portfolio-deleted.event.ts (по образцу
  asset-created.event; тесты: имя, type, payload_id и данные).
- application/queries/portfolio-tree.ts — чистые функции над записями: buildPortfolioTree
  собирает корни с вложенными children, flattenPortfolioTree разворачивает дерево в массив.
  Вход уже отсортирован базой, порядок братьев сохраняется. Тест portfolio-tree.spec.ts:
  сборка из плоского списка (вложенность, порядок братьев), развёртка (родитель раньше
  дочерних), пустой вход — пустой массив.
- infrastructure/repositories/portfolio.queries.ts: PORTFOLIO_INSERT_QUERY,
  PORTFOLIO_UPDATE_QUERY, PORTFOLIO_DELETE_QUERY, PORTFOLIO_DESCENDANTS_QUERY (рекурсивный
  CTE), PORTFOLIO_TREE_LOCK_QUERY и ключ PORTFOLIO_TREE_LOCK_KEY.
- infrastructure/repositories/portfolio.repository.ts с portfolio.repository.interface.ts
  (токен IPortfolioRepository) и portfolio.repository.provider.ts. Методы:
  save — как у ассетов: SELECT … FOR UPDATE, затем INSERT или UPDATE; UPDATE пишет name,
  parent_id, updated_at; findById — запись или undefined; list — все строки
  ORDER BY created_at ASC, id ASC; deleteById — DELETE … RETURNING; undefined, если строки
  не было; findDescendantIds — id всех потомков без самого баланса; lockTree — рекомендательная
  блокировка; имеет смысл только в транзакции.
- Тест репозитория: текст SQL и параметры вставки, обновления под FOR UPDATE (пишутся name,
  parent_id, updated_at, но не created_at), чтения, списка с сортировкой, удаления, поиска
  потомков, блокировки с её ключом; ошибки базы.
- В Nest пока ничего не зарегистрировано, поведение приложения прежнее.

### Task 4: Команды и обработчики

- Команды в application/commands/: create-portfolio.cmd.ts (name, parentId),
  update-portfolio.cmd.ts (id, name, parentId), delete-portfolio.cmd.ts (id).
- Обработчики в application/command-handlers/ с провайдерами. Каждый первой инструкцией
  транзакции берёт lockTree и работает в одной транзакции через @Transactional().
  Создание и удаление пишут запись и своё событие, обновление — только запись, без события.
- Создание: пустое имя — отказ до транзакции; родитель ищется, без него NotFoundError;
  запись и portfolio.created.
- Обновление: пустое имя или команда без полей — отказ до транзакции; баланс читается, без
  него NotFoundError. Если имя и родитель не изменились — возвращается запись без записи в
  базу. При переносе родитель ищется (NotFoundError), затем проверка на себя и на потомков
  через findDescendantIds (ConflictError); после неё запись.
- Удаление: баланс читается (NotFoundError), есть потомки — ConflictError, затем deleteById
  и portfolio.deleted.
- Тесты по образцу create-asset.handler.spec.ts: порядок «транзакция, блокировка, чтение,
  запись, событие, коммит» у создания и удаления и без события у обновления; откат при ошибке
  блокировки или записи (у создания и удаления — ещё и события); 404 при создании с
  отсутствующим родителем, при изменении и удалении несуществующего баланса; 409 при удалении
  с дочерними и при переносе под себя или под потомка; отказ до транзакции на пустом имени;
  неизменённая команда не пишет в базу.

### Task 5: Запросы и обработчики запросов

- Запросы в application/queries/: get-portfolio.query.ts, list-portfolios.query.ts,
  get-portfolio-tree.query.ts.
- Обработчики в application/query-handlers/: получить — findById, без него NotFoundError;
  список — list, затем buildPortfolioTree и flattenPortfolioTree; дерево — list, затем
  buildPortfolioTree.
- Тесты: 404; список и дерево собраны из одного вызова list в порядке дерева; ошибка базы.
- Обработчики ещё не зарегистрированы, поведение приложения прежнее.

### Task 6: HTTP и модуль

- infrastructure/controllers/dto/create-portfolio.dto.ts и update-portfolio.dto.ts.
  Для name — @ValidateIf((_, value) => value !== undefined), а не @IsOptional: он пропускает
  null, а name: null должно давать 400. Для parentId — @IsOptional() и @IsUUID(): null
  допустим, это корень.
- infrastructure/controllers/portfolio.controller.ts: ParseUUIDPipe для :id, исключительный
  результат через toHttpException, PATCH без name и parentId — BadRequestException. Маршруты
  list и tree объявлены раньше :id.
- portfolio.module.ts с импортом EventModule и экспортом IPortfolioRepository; регистрация в
  src/modules/app.module.ts.
- Тесты контроллера: юнит — какая команда уходит в обработчик, три значения parentId, 400 на
  пустой PATCH, 404, 409, 500; HTTP — шесть маршрутов, коды 201, 200 и 204, не-UUID в пути
  даёт 400, /list и /tree не попадают в /:id, 409 на удаление баланса с дочерними,
  parentId: null делает баланс корнем.
- По желанию — portfolio.module.spec.ts: собрать PortfolioModule с заглушкой вместо
  EventModule и проверить, что контроллер и все токены находятся.
- После задачи CRUD и дерево работают по HTTP.

### Task 7: Документация AGENTS.md

- В разделе «Структура» добавить модуль src/modules/domain/portfolio/.
- В разделе «Правила кода» добавить маршрут api/v1/portfolios и правило ответов контроллера
  портфелей: исключительный результат переводится через toHttpException — NotFoundError даёт
  404, ConflictError даёт 409, остальное 500 с текстом ошибки. Контроллеры ассетов и
  провайдеров остаются на прежнем правиле, их «не найдено» по-прежнему 500.

### Task 8: Проверка

`npm run lint`, `npm test`, `npm run build`, затем вручную по HTTP:

- создать корень, под ним два дочерних, под одним из них внука;
- прочитать /list и /tree;
- переименовать;
- перенести внука под второго дочернего и в корень (parentId: null);
- получить 409 на удаление баланса с дочерними и на перенос под своего потомка и под себя;
- удалить лист;
- убедиться, что в events у балансов есть только portfolio.created и portfolio.deleted,
  а переименование и перенос событий не оставили.

- Expected: lint без замечаний, все тесты зелёные, build проходит; ручная проверка — если
  база и сервер недоступны в этой среде, зафиксировать это в отчёте.

## Риски и открытые вопросы (решены в карточке)

1. Карточка «Модуль элементов портфеля» переиспользует ConflictError/409 и блокировку.
2. Привязка баланса к счёту — вне рамок; полей привязки здесь нет.
3. Изменения балансов идут по очереди через блокировку; таймаут пула 5 секунд.
4. История переименований/переносов не хранится — решение владельца на MVP.
5. GET /portfolios/list и /tree объявить раньше GET /portfolios/:id.
6. Неизменённый PATCH не меняет updated_at и не пишет в базу.
7. Удаление необратимо; каскада по дочерним нет.
8. Существующие контроллеры не трогаются: «не найдено» у них остаётся 500.

## Вне рамок карточки

Элементы баланса; стоимость и общий баланс; привязка к счетам приложений и синхронизация;
история переименований и переносов; ручной порядок, ограничение глубины, поиск и пагинация;
перевод существующих контроллеров на toHttpException; пользователи и доступы.
