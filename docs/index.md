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
