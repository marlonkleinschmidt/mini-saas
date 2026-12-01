# Mini SaaS

Plataforma SaaS multi-tenant em que empresas gerenciam um catálogo de produtos e conversam com um
agente de IA que responde com base nesse catálogo. Os requisitos completos estão no `PRD.md`, na
raiz do repositório, que é a fonte única de verdade do projeto.

## Monorepo

| Workspace         | Pacote                | Conteúdo                                                           |
| ----------------- | --------------------- | ------------------------------------------------------------------ |
| `packages/shared` | `@mini-saas/shared`   | Schemas Zod, constantes e DTOs (contrato entre frontend e backend) |
| `backend`         | `@mini-saas/backend`  | API Express 5, worker BullMQ e scheduler                           |
| `frontend`        | `@mini-saas/frontend` | SPA React 19 + Vite                                                |

## Primeiros passos

Requisitos: Node.js 24 (`.nvmrc`), npm 10+ e Docker.

```bash
npm install          # lockfile único na raiz
npm run dev:setup    # gera .env de desenvolvimento e ./secrets/* (gitignored)
npm run dev          # sobe a stack de desenvolvimento com Docker Compose
```

`npm run dev` sobe mongodb (replica set `rs0`), redis_queue, redis_cache, mailpit, api, worker,
scheduler e web. Portas no host: api `3000`, web `5173`, Mailpit `8025` e MongoDB `127.0.0.1:27017`
(use `directConnection=true` no Compass). A api aguarda as dependências e aplica as migrations antes
de subir. Conferência rápida:

```bash
curl localhost:3000/api/health         # {"status":"ok"}
curl localhost:3000/api/health/ready   # mongo, redisQueue e redisCache "up"
```

Migrations (migrate-mongo, com lock entre réplicas):

```bash
docker compose exec api npm run migrate:status   # também: migrate:up, migrate:down
npm run migrate:create -- <descricao>            # cria o arquivo em backend/migrations
```

No Windows fora do WSL2 o hot reload por bind mount exige polling: defina
`CHOKIDAR_USEPOLLING=true` no `.env` e recrie o serviço `web` (`docker compose up -d web`).

## Frontend

A SPA roda em `http://localhost:5173`. Em desenvolvimento o Vite faz proxy de `/api`, `/socket.io` e
`/admin/queues` para a api (`API_PROXY_TARGET`, `http://api:3000` no compose), então os cookies de
sessão ficam no mesmo host da SPA. O visual segue `design_system/design-system.html`: os tokens
estão em `frontend/src/styles/globals.css` (as escalas padrão do Tailwind são zeradas, então classes
fora do design system não são geradas) e os componentes em `frontend/src/components/ui`.

Gate de qualidade, obrigatório ao fim de cada tarefa:

```bash
npm run lint && npm run typecheck && npm run build
```

## Documentação

```bash
pip install -r docs/requirements.txt
npm run docs:serve   # http://127.0.0.1:8000
npm run docs:build   # build estático em site/ (modo --strict)
```
