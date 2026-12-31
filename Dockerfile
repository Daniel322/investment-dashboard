# Сборка многоэтапная: миграции живут в dev-зависимостях, поэтому в рабочем
# образе их нет — для наката используется отдельный этап migrate (компоуз).

# base — общая база с московским временем (события пишутся настенным временем).
FROM node:24-slim AS base
ENV TZ=Europe/Moscow
WORKDIR /app

# prod-deps — только прод-зависимости рабочего образа.
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# build — полные зависимости и сборка dist.
FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# migrate — разовый образ наката миграций (docker compose run --rm migrate).
FROM build AS migrate
CMD ["npm", "run", "migrate:up"]

# runtime — рабочий образ: dist и прод-зависимости, без сборочных инструментов.
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json package-lock.json ./
USER node
CMD ["node", "dist/main"]
