# syntax=docker/dockerfile:1.7
# Imagem da api, do worker e do scheduler (§26.2). Contexto de build: raiz do monorepo.
FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace backend --workspace packages/shared --include-workspace-root

# alvo usado pelo docker-compose.yml de desenvolvimento (hot reload; o código vem por bind mount)
FROM deps AS dev
COPY tsconfig.base.json ./
# Binários locais (tsx) no PATH: o compose executa `exec tsx watch ...` sem npm/npx no meio,
# que rodam o script via `sh -c` e não repassam o SIGTERM (sem graceful shutdown).
ENV NODE_ENV=development PATH=/app/node_modules/.bin:$PATH
WORKDIR /app/backend
CMD ["tsx", "watch", "--conditions=development", "src/server.ts"]

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY backend backend
RUN npm run build -w packages/shared && npm run build -w backend

FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace backend --workspace packages/shared

FROM node:24-bookworm-slim AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends tini ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages/shared/package.json ./packages/shared/
COPY --from=build --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=node:node /app/backend/package.json ./backend/
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/backend/migrations ./backend/migrations
COPY --from=build --chown=node:node /app/backend/migrate-mongo-config.js ./backend/
COPY --chown=node:node docker/api/entrypoint-api.sh docker/api/entrypoint-worker.sh /app/docker/
RUN chmod 755 /app/docker/*.sh && mkdir -p /data/media/tmp && chown -R node:node /data/media
USER node
WORKDIR /app/backend
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/app/docker/entrypoint-api.sh"]
