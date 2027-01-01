# Investment dashboard

REST-сервис на NestJS 11: собирает цены инвестиционных активов из Bybit и
Т-Инвестиций в PostgreSQL, хранит балансы (дерево портфелей с элементами),
умеет подтягивать позиции из брокеров и отдаёт историю цен для графика.

Маршруты: `api/v1/assets`, `api/v1/mod/<провайдер>` (отладочные), `api/v1/portfolios`,
`/health`. Назначение модулей — комментарии в коде (по-русски) и `AGENTS.md`.

## Настройки

Сервис читает переменные окружения (список и обязательность — zod-схема в
`src/modules/infrastructure/config/config.ts`); пример — `.env.example`:

- `DB_URL` — адрес PostgreSQL;
- `BYBIT_API_KEY`, `BYBIT_API_SECRET` — ключи Bybit (только на чтение);
  `BYBIT_TESTNET` — песочница, по умолчанию `false`; `BYBIT_TIMEOUT_MS` — таймаут, необязательно;
- `TINVEST_TOKEN` — токен Т-Инвестиций; `TINVEST_SANDBOX` — песочница;
  `TINVEST_TIMEOUT_MS` — таймаут, необязательно;
- `PORT` — порт сервиса, по умолчанию 3000.

При старте сервис проверяет связь с PostgreSQL, Bybit и Т-Инвестициями
и падает при неверных учётных данных. Кроны цен и синхронизации позиций
начинают работать сразу.

Требуется Node.js 24.5+ (российский корень сертификатов Т-Инвестиций);
версия зафиксирована в `engines` и `.nvmrc`.

## Локальный запуск

```bash
cp .env.example .env      # и вписать DB_URL и ключи вместо POSTGRES_*/APP_PORT
npm ci
npm run migrate:up        # применить миграции
npm run start:dev         # или npm run build && npm run start:prod
```

Проверка перед выпуском (тесты, типы, стиль — всё без записи в файлы):

```bash
npm run verify
```

## Запуск на сервере

Образы собираются на самом сервере, реестр не нужен. Нужен Docker с compose.

```bash
cp .env.example .env      # заполнить POSTGRES_*, APP_PORT, BYBIT_*, TINVEST_*
docker compose build
docker compose run --rm migrate   # накатить миграции разовой командой
docker compose up -d              # поднять базу и приложение
```

Приложение слушает порт только на `127.0.0.1` сервера (по умолчанию `APP_PORT=18080`):
снаружи до него достучится только SSH-туннель до VPS, вход проверяет Caddy
(пример блока — `docs/release/Caddyfile.example`, карточка «доработки vps для релиза»).
Живость видна по `GET /health` — 200 и `{"status":"ok"}`; базу она не проверяет.

Проверка изнутри сервера:

```bash
curl http://127.0.0.1:18080/health   # порт из APP_PORT вашего .env
```

## Обновление

```bash
git pull
docker compose build
docker compose run --rm migrate   # новые миграции, если есть
docker compose up -d              # пересоздать контейнер приложения
```

Миграции при старте сервиса не выполняются — только командой выше.

## Резервная копия и восстановление

Данные базы живут в Docker-томе `db-data`: `docker compose down -v` или
удаление тома их стирают.

```bash
# Копия: переменные читаются внутри контейнера, поэтому sh -c
docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup.sql

# Восстановление в пустую базу
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"' < backup.sql
```

Пароль базы — без спецсимволов (например, hex), иначе он сломает адрес
подключения, который компоуз собирает из `POSTGRES_*`.

## Структура

Модули и правила кода описаны в `AGENTS.md`; команды миграций — `npm run
migrate:up` / `npm run migrate:down` (рукописный SQL в `migrations/`).
