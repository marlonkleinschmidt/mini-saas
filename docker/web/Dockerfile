# syntax=docker/dockerfile:1.7
# Imagem do frontend (§26.8). Contexto de build: raiz do monorepo.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace frontend --workspace packages/shared --include-workspace-root
COPY packages/shared packages/shared
COPY frontend frontend
ARG VITE_API_BASE_URL=/api
ARG VITE_SOCKET_PATH=/socket.io
ARG VITE_APP_NAME="Mini SaaS"
RUN npm run build -w packages/shared \
  && rm -rf frontend/dist \
  && npm run build -w frontend

# alvo de desenvolvimento (vite dev server; o código vem por bind mount)
FROM build AS dev
WORKDIR /app/frontend
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/web/security-headers.inc /etc/nginx/conf.d/security-headers.inc
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY --chmod=755 docker/web/entrypoint-web.sh /usr/local/bin/entrypoint-web.sh
EXPOSE 8080
# Drenagem no encerramento; o entrypoint repassa ao /docker-entrypoint.sh original da imagem.
ENTRYPOINT ["/usr/local/bin/entrypoint-web.sh"]
CMD []
