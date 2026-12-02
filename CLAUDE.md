# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Estado do projeto

Projeto greenfield. `PRD.md` é a **fonte única de verdade** (requisitos RF-xx, RNF-xx, decisões D-xx, sprints §29, Definition of Done §30). `backend/` e `frontend/` ainda estão vazios; a implementação segue as sprints da §29 **uma por vez, em ordem**, sem adiantar funcionalidades nem criar abstrações sem uso. Antes de cada tarefa, leia as seções da PRD citadas na sprint. Em conflito com qualquer outra fonte, valem as decisões da §2. Ao concluir, marque `[x]` na PRD e registre em uma linha qualquer desvio (nova linha na §2 se for decisão).

`design_system/design-system.html` é a referência visual obrigatória: toda cor, raio, sombra, fonte e animação do frontend deve existir lá (§22). O DS só documenta o tema escuro; o tema claro é a §22.4 da PRD (camada semântica com os mesmos tokens) — componentes e telas usam só a camada semântica (`text-fg`, `*-ink/{alfa}`, `text-accent`...), nunca `white`/`night-*`/`text-brand-*` direto.

## Comandos (raiz do monorepo npm workspaces — §8.1)

```bash
npm install                 # lockfile único na raiz
npm run dev:setup           # gera .env de dev e ./secrets/* (gitignored)
npm run dev                 # docker compose up --build (mongo rs0, redis_queue, redis_cache, mailpit, api, worker, scheduler, web)
docker compose exec api npm run seed   # dados demo; senha Demo@12345, ex.: owner@aurora.demo
npm run lint && npm run typecheck && npm run build   # gate obrigatório ao fim de cada tarefa/sprint
npm run migrate:create -- <nome> | migrate:up | migrate:down
npm run create-superadmin -- --email ... --name ...
npm run docs:serve | docs:build      # MkDocs (--strict)
```

Workspace isolado: `npm run <script> -w backend|frontend|packages/shared`. Portas dev: api 3000, web 5173 (Vite faz proxy de `/api`, `/socket.io`, `/admin/queues`), Mailpit UI 8025.

**Não há testes automatizados** (decisão do projeto, §1.4/§30.2). Validação = gate acima + roteiro de verificação manual da sprint.

No Windows fora do WSL2, hot reload exige polling (`CHOKIDAR_USEPOLLING=true`).

## Arquitetura (visão geral)

Monorepo: `packages/shared` (`@mini-saas/shared`: schemas Zod, constantes de papéis/permissões/filas/eventos de socket, DTOs — **contrato entre front e back**), `backend` (Express 5 + Mongoose + BullMQ + Socket.IO + LangGraph), `frontend` (React 19 + Vite + TanStack Query + Tailwind v4). Node 24, TypeScript strict, ESM `NodeNext`.

O backend tem **três entrypoints** que compartilham `src/`:
- `server.ts` → api HTTP + Socket.IO. **Nunca** executa trabalho pesado (LLM, PDF, CSV, SMTP): apenas persiste, enfileira e responde `202 { data: { task } }`.
- `worker.ts` → um `Worker` BullMQ por fila (`ai`, `email`, `reports`, `imports`, `maintenance`). Único lugar onde `modules/ai` roda.
- `scheduler.ts` → só `upsertJobScheduler`/`removeJobScheduler`; não instancia Workers.

Fluxo assíncrono: api cria `background_tasks` + enfileira (`jobId` = idempotencyKey/taskId) → worker processa via `createProcessor` (`base/jobs`), que valida payload, restaura o contexto do tenant, atualiza task, cria notificação → publica em Redis Pub/Sub `app:events` → api faz bridge para Socket.IO com `io.local.to(room)` (evita duplicação com N réplicas). Chat (D-04) segue o mesmo padrão: `POST /api/chat` retorna 202 e a resposta chega por `chat:message.delta/completed`.

Dois Redis distintos: `redis_queue` (BullMQ, noeviction) e `redis_cache` (cache, rate limit, Pub/Sub, adapter do Socket.IO).

### Invariantes que exigem leitura de vários arquivos

- **Multi-tenancy no ODM** (§10): `tenantId` vem **só** do JWT via `AsyncLocalStorage` (`base/context/tenant-context.ts`), nunca de body/query/params/header; schemas de entrada usam `.strict()`. O `tenant-plugin` injeta `{ tenantId }` em todas as queries/aggregates e lança `TenantContextError` sem contexto. Escape só via `runAsPlatform()` / `setOptions({ platform: true })`, permitido apenas em login/refresh/reset, scripts, jobs de manutenção e `/api/platform/*` — sempre com comentário justificando. Id de outro tenant → 404, nunca 403. `$lookup` precisa filtrar `tenantId` (`tenantLookup()`). Thread LangGraph = `${tenantId}:${conversationId}`. Chaves de cache prefixadas `t:{tenantId}:`.
- **Config**: `backend/src/core/config.ts` é o **único** leitor de `process.env` (Zod + convenção `<VAR>_FILE` para Docker Secrets); regra ESLint bloqueia o resto.
- **Camadas**: routes → controller → service → model. Controller nunca importa model (regra ESLint). Regra de instância ("só o dono da conversa") fica no service; permissão de papel em `modules/<x>/permissions.ts` + `authorize('x:y')` na rota (matriz §13).
- **Rotas fechadas por padrão**; ordem de middlewares em `core/app.ts` é normativa (§11.6). Toda mutação exige `X-CSRF-Token` (double-submit assinado).
- **Índices**: declarar no schema **e** criar migration migrate-mongo (fonte de verdade em produção; `autoIndex: false`; `createIndexes()`, nunca `syncIndexes()`).
- **Agente de IA** (§17): tools nunca recebem `tenantId` do LLM; chamam `ProductService` sob o contexto ALS e conferem `runtime.context.tenantId`. Modelo `gpt-5.5-mini` via `OPENAI_MODEL`.
- Preço sempre em `priceCents` (inteiro, BRL); formatação só no frontend. Datas UTC no banco, exibição `America/Sao_Paulo`.

### Contrato de API (§14)
Respostas `{ data }`, listas `{ data, meta: { page, pageSize, total, totalPages } }`, erros `{ error: { code, message (pt-BR), details?, requestId } }`. Nova rota = schema Zod em `packages/shared` + `authorize` + rate limit se sensível + entrada em `docs/api.md`.

### Frontend (§21)
Rotas visíveis em português (`/produtos`, `/entrar`), código em inglês. Cada feature em `src/features/<x>/` com `api/`, `hooks/` e query keys centralizadas. Só componentes de `src/components/ui` (sem lib externa de componentes) e tokens do DS em `styles/globals.css`. Toda tela tem loading (skeleton)/vazio/erro, é responsiva de 320 px a 1440+ px e em pt-BR.

## Convenções

Código e identificadores em inglês; UI, mensagens de erro e docs em pt-BR. Prettier com aspas simples (`singleQuote`, `jsxSingleQuote`), `printWidth: 100`. Versões exatas para deps críticas (express, mongoose, bullmq, langchain*, socket.io); não adicionar dependências fora da §7 sem registrar decisão na §2. Atualizar `docs/` quando o comportamento externo mudar.

## Subagentes

Definidos em `.claude/agents/`: `backend-engineer`, `jobs-realtime-engineer`, `ai-agent-engineer`, `frontend-engineer`, `devops-engineer` e `tenant-security-reviewer` (revisão somente leitura + gate de lint/typecheck/build ao fim de cada sprint).
