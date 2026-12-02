# Arquitetura

Visão dos componentes, dos fluxos assíncronos e do modelo de dados. Os diagramas são os mesmos do
`PRD.md` (fonte única de verdade).

## Componentes

```mermaid
flowchart LR
  user((Usuário)) -->|HTTPS| cf[Cloudflare proxy]
  cf -->|HTTPS| traefik[Traefik v3<br/>TLS wildcard DNS-01]
  subgraph traefik_public
    traefik
    web[web<br/>Nginx + build Vite]
    api[api<br/>Express 5 + Socket.IO]
  end
  traefik -->|/api, /socket.io, /admin/queues| api
  traefik -->|demais rotas| web
  subgraph mini-saas_internal
    api
    worker[worker<br/>BullMQ Workers + LangGraph]
    scheduler[scheduler<br/>upsertJobScheduler]
    mongo[(MongoDB 8<br/>replica set rs0)]
    rq[(redis_queue<br/>noeviction + AOF)]
    rc[(redis_cache<br/>allkeys-lru)]
  end
  api --> mongo
  api --> rq
  api --> rc
  worker --> mongo
  worker --> rq
  worker --> rc
  scheduler --> rq
  subgraph mini-saas_egress
    worker
    scheduler
  end
  worker -->|HTTPS| openai[(OpenAI API)]
  worker -->|SMTP| smtp[(Servidor SMTP)]
```

- **api** (`server.ts`): HTTP + Socket.IO. Persiste, enfileira e responde; nunca executa trabalho
  pesado (IA, PDF, CSV, SMTP).
- **worker** (`worker.ts`): um `Worker` BullMQ por fila (`ai`, `email`, `reports`, `imports`,
  `maintenance`); único lugar onde o agente de IA roda.
- **scheduler** (`scheduler.ts`): só registra os agendamentos (`upsertJobScheduler`); não processa
  jobs.
- **redis_queue** é exclusivo do BullMQ (`noeviction` + AOF); **redis_cache** guarda cache de
  sessão, rate limit, Pub/Sub de eventos e o adapter do Socket.IO.

## Fluxo do chat

`POST /api/chat` não executa o agente: grava a pergunta, cria a resposta `pending`, enfileira
`chat.reply` e responde `202`. A resposta chega por Socket.IO.

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as api
  participant RQ as redis_queue
  participant W as worker
  participant DB as MongoDB
  participant AI as OpenAI
  participant RC as redis_cache (Pub/Sub)
  FE->>API: POST /api/chat {message, conversationId?}
  API->>DB: cria conversation (se nova), chat_message(user), chat_message(assistant, pending)
  API->>RQ: add chat.reply {tenantId,userId,conversationId,assistantMessageId}
  API-->>FE: 202 {conversation, userMessage, assistantMessage}
  RQ->>W: job chat.reply
  W->>W: runWithTenantContext(tenantId)
  W->>AI: agent.stream(messages, tools)
  AI-->>W: tool_call search_products(...)
  W->>DB: Product.find (filtro tenantId automático)
  W->>AI: resultado da tool
  AI-->>W: tokens
  W->>RC: publish chat:message.delta (throttle 100 ms)
  RC->>API: subscriber
  API-->>FE: socket emit user:{userId} chat:message.delta
  W->>DB: atualiza assistant message (completed, content, productRefs, usage)
  W->>RC: publish chat:message.completed
  API-->>FE: chat:message.completed
```

## Tarefa em segundo plano

1. Frontend chama endpoint de disparo (`POST /api/reports/products-pdf`) → botão em loading.
2. api valida, cria `background_tasks` (`status: queued`, `idempotencyKey`), enfileira o job com `jobId = idempotencyKey` e retorna **202** `{ task }`.
3. Frontend mostra toast "Estamos gerando seu relatório. Você será notificado quando ficar pronto." e libera o botão.
4. worker restaura contexto do tenant, processa, atualiza progresso (`task:updated`), persiste resultado.
5. worker cria `notifications` e publica evento → api emite `notification:new` + `notification:unread-count` + `task:updated`.
6. Frontend exibe toast clicável e incrementa o contador do sino.

## Princípios

- **Módulos por domínio** no backend; controller → service → model (controller nunca toca model).
- **Tenant isolation no ODM** (plugin), não na boa vontade de cada query.
- **Um único ponto de config** (`backend/src/core/config.ts`).
- **Schemas Zod compartilhados** (`packages/shared`) como contrato entre front e back.
- **API nunca executa trabalho pesado**: tudo que chama rede externa (OpenAI, SMTP) ou é CPU-bound (PDF, CSV) vai para fila.

## Jornadas principais

```mermaid
journey
  title Jornadas principais
  section Onboarding
    Criar conta da empresa: 5: owner
    Convidar equipe: 4: owner
    Aceitar convite e definir senha: 4: member
  section Catálogo
    Cadastrar produto com imagem: 5: admin
    Importar CSV em segundo plano: 4: admin
    Receber notificação de importação concluída: 5: admin
  section Atendimento
    Perguntar ao agente sobre produtos: 5: member
    Ver resposta em streaming com cards de produtos: 5: member
  section Relatórios
    Gerar PDF do catálogo: 4: owner
    Baixar via link assinado pela central de notificações: 5: owner
```

## Modelo de dados

Coleções de domínio têm `tenantId` obrigatório e imutável (ver [Multi-tenant](multi-tenant.md)).
`tenants`, `refresh_tokens` e `password_reset_tokens` são coleções de plataforma.

```mermaid
erDiagram
  TENANTS ||--o{ USERS : possui
  TENANTS ||--o{ PRODUCTS : possui
  TENANTS ||--o{ INVITATIONS : possui
  TENANTS ||--o{ MEDIA_FILES : possui
  USERS ||--o{ REFRESH_TOKENS : tem
  USERS ||--o{ CONVERSATIONS : inicia
  CONVERSATIONS ||--o{ CHAT_MESSAGES : contem
  CHAT_MESSAGES }o--o{ PRODUCTS : referencia
  PRODUCTS }o--o| MEDIA_FILES : imagem
  USERS ||--o{ NOTIFICATIONS : recebe
  USERS ||--o{ BACKGROUND_TASKS : dispara
  BACKGROUND_TASKS }o--o| MEDIA_FILES : resultado
```

## Stack

| Camada     | Tecnologia                                                                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime    | Node.js **24 LTS** (`.nvmrc`: `24`; `engines.node`: `>=24 <25`), npm ≥ 10                                                                                                                                                                                           |
| Linguagem  | TypeScript 5.x, `strict: true`, ESM (`"type": "module"`, `module`/`moduleResolution`: `NodeNext`)                                                                                                                                                                   |
| API        | Express **5**, helmet, cors, cookie-parser, express-rate-limit + rate-limit-redis, multer, pino + pino-http                                                                                                                                                         |
| Banco      | MongoDB **8** (replica set de nó único `rs0`), Mongoose 8.x, migrate-mongo ≥ 11 (com lock)                                                                                                                                                                          |
| Filas      | BullMQ 5.x (Workers, Job Schedulers), ioredis, @bull-board/express + @bull-board/api                                                                                                                                                                                |
| Tempo real | Socket.IO 4.x + @socket.io/redis-adapter                                                                                                                                                                                                                            |
| Auth       | jsonwebtoken, argon2 (argon2id)                                                                                                                                                                                                                                     |
| IA         | `langchain` ≥ 1.0, `@langchain/core` ≥ 1.0, `@langchain/openai` ≥ 1.0, `@langchain/langgraph` ≥ 1.0, `@langchain/langgraph-checkpoint-mongodb`                                                                                                                      |
| Arquivos   | multer (disk storage em diretório temporário dentro de `MEDIA_ROOT/tmp`), `file-type` (magic bytes)                                                                                                                                                                 |
| PDF        | PDFKit (geração), pdf-lib (merge, marca d'água, anexos/metadados)                                                                                                                                                                                                   |
| Email      | Nodemailer (SMTP)                                                                                                                                                                                                                                                   |
| CSV        | `csv-parse` (stream)                                                                                                                                                                                                                                                |
| Frontend   | React **19**, Vite 6+, React Router 7 (modo biblioteca/data router), TanStack Query 5, React Hook Form 7 + `@hookform/resolvers/zod`, Zod 3/4 (mesma versão no monorepo), Axios, socket.io-client, date-fns + date-fns-tz, Tailwind CSS v4, `lucide-react` (ícones) |
| Seed       | @faker-js/faker (locale `pt_BR`)                                                                                                                                                                                                                                    |
| Qualidade  | ESLint 9 (flat config) + typescript-eslint + eslint-plugin-react-hooks + eslint-config-prettier; Prettier (`singleQuote: true`)                                                                                                                                     |
| Docs       | MkDocs + Material for MkDocs + suporte mermaid (`pymdownx.superfences` custom fence)                                                                                                                                                                                |
| Infra      | Docker, Docker Compose (dev), Docker Swarm (prod), Traefik **v3**, Nginx (imagem `nginxinc/nginx-unprivileged`), Let's Encrypt DNS-01 Cloudflare, GHCR                                                                                                              |

> Regra: fixar versões exatas no `package.json` (sem `^` para dependências críticas: express, mongoose, bullmq, langchain*, socket.io) e commitar o `package-lock.json` da raiz (workspaces usam um único lockfile na raiz).
