# Mini SaaS

Plataforma SaaS **multiempresa** (multi-tenant) para gestão de catálogo de produtos, com equipe,
convites, tarefas em segundo plano, notificações em tempo real e um **assistente de IA** que
responde perguntas sobre o catálogo da empresa.

> Este README é a porta de entrada para quem acabou de chegar ao projeto. A especificação completa
> (requisitos, decisões e sprints) está em [`PRD.md`](PRD.md), e a documentação técnica detalhada
> fica em [`docs/`](docs/) (publicável com MkDocs).

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Stack tecnológica](#2-stack-tecnológica)
3. [Arquitetura](#3-arquitetura)
4. [Pré-requisitos](#4-pré-requisitos)
5. [Configuração do ambiente de desenvolvimento](#5-configuração-do-ambiente-de-desenvolvimento)
6. [Perfis de acesso e permissões](#6-perfis-de-acesso-e-permissões)
7. [Configurar a OpenAI e testar o chat com IA](#7-configurar-a-openai-e-testar-o-chat-com-ia)
8. [Fluxos principais de utilização](#8-fluxos-principais-de-utilização)
9. [Comandos úteis](#9-comandos-úteis)
10. [Solução de problemas](#10-solução-de-problemas)
11. [Boas práticas de desenvolvimento](#11-boas-práticas-de-desenvolvimento)
12. [Checklist de primeiro acesso](#12-checklist-de-primeiro-acesso)

---

## 1. Visão geral

### O que é e qual problema resolve

O Mini SaaS permite que várias empresas usem o mesmo sistema, cada uma vendo **somente os seus
dados**. Cada empresa (chamada de _tenant_ no código) cadastra seus produtos, convida a equipe e
conta com um assistente de IA que responde perguntas como "Qual o produto mais barato?" ou "O que
vocês têm na categoria Áudio?" consultando o catálogo real da empresa.

Uma equipe de operação (o **superadmin**) acompanha todas as empresas e pode suspendê-las ou
reativá-las.

### Principais funcionalidades (implementadas)

| Área                     | O que faz                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Cadastro e login         | Autocadastro de empresa (cria a empresa e o usuário proprietário), login, logout, "sair de todas as sessões", esqueci/redefinir senha |
| Equipe e convites        | Convite por email (link válido por 7 dias), troca de papel, ativação/desativação de usuários                                          |
| Catálogo de produtos     | CRUD de produtos, upload de imagem, busca/filtros, importação por CSV                                                                 |
| Chat com IA              | Conversas com um agente (LangChain + OpenAI) que consulta o catálogo por _tools_; resposta em streaming via WebSocket                 |
| Tarefas em segundo plano | Relatório PDF do catálogo, resumo do catálogo por IA e importação CSV, processados em filas, com progresso em tempo real              |
| Notificações             | Notificações persistidas e entregues em tempo real (Socket.IO), com contador de não lidas                                             |
| Emails                   | Boas-vindas, convite, redefinição de senha, senha alterada, convite aceito (em dev, capturados pelo Mailpit)                          |
| Plataforma (superadmin)  | Totais da plataforma, lista de empresas, suspender/reativar empresa e monitor de filas (Bull Board)                                   |
| Interface                | SPA em pt-BR, tema claro/escuro, landing page pública, responsiva                                                                     |

### Como os módulos se relacionam

```mermaid
flowchart LR
  U[Usuário no navegador] --> WEB[Frontend React]
  WEB -->|REST /api| API[api Express]
  WEB <-->|Socket.IO| API
  API --> MONGO[(MongoDB)]
  API -->|enfileira jobs| RQ[(redis_queue)]
  RQ --> WORKER[worker BullMQ]
  SCHED[scheduler] -->|jobs periódicos| RQ
  WORKER --> MONGO
  WORKER -->|LLM| OPENAI[(OpenAI)]
  WORKER -->|SMTP| MAIL[(Mailpit / SMTP)]
  WORKER -->|publica eventos| RC[(redis_cache Pub/Sub)]
  RC --> API
```

Em uma frase: o **frontend** conversa com a **api**; a api grava no **MongoDB** e, quando a tarefa
é pesada (IA, PDF, CSV, email), apenas **enfileira** um job e responde na hora. O **worker**
processa o job e avisa a api pelo Redis; a api repassa o aviso ao navegador por **WebSocket**.

---

## 2. Stack tecnológica

Versões conforme os `package.json` do repositório.

### Linguagem e organização

| Tecnologia                       | O que é                                    | Papel no projeto                                                                                        | Por que                                                                   | Integração                                                                     |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **TypeScript 5.9** (strict, ESM) | JavaScript com tipos estáticos             | Linguagem de todo o código (backend, frontend e pacote compartilhado)                                   | Pega erros em tempo de compilação e permite compartilhar tipos front/back | `tsc` faz o typecheck; `tsx` executa o backend em dev; Vite compila o frontend |
| **Node.js 24**                   | Runtime JavaScript no servidor             | Executa api, worker, scheduler e scripts                                                                | Versão LTS atual; definida em `.nvmrc` e em `engines`                     | Imagens Docker `node:24-bookworm-slim`                                         |
| **npm workspaces**               | Monorepo nativo do npm                     | Une `packages/shared`, `backend` e `frontend` com um único `package-lock.json`                          | Sem ferramenta extra; um `npm install` instala tudo                       | O backend e o frontend importam `@mini-saas/shared`                            |
| **Zod 4**                        | Validação de dados com inferência de tipos | Valida entradas da API, variáveis de ambiente (`config.ts`), payloads de jobs e formulários do frontend | Um schema serve de validação **e** de tipo TypeScript                     | Schemas ficam em `packages/shared` e são usados pelos dois lados               |

### Backend

| Tecnologia                                | O que é                                   | Papel no projeto                                                                          | Por que / integração                                                                     |
| ----------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Express 5**                             | Framework HTTP minimalista                | API REST em `/api/*`, organizada em `routes → controller → service → model`               | Simples e conhecido; middlewares de segurança em ordem fixa em `backend/src/core/app.ts` |
| **Mongoose 8**                            | ODM (mapeamento de documentos) do MongoDB | Models, validação de schema e o **plugin de tenant** que filtra toda query por `tenantId` | Plugins permitem impor o isolamento entre empresas em um único lugar                     |
| **migrate-mongo**                         | Migrations para MongoDB                   | Cria os índices das coleções (`backend/migrations/`)                                      | Índices versionados e aplicados automaticamente na subida da api                         |
| **helmet, cors, cookie-parser**           | Middlewares de segurança e cookies        | Cabeçalhos de segurança, CORS restrito a `CORS_ORIGINS`, leitura dos cookies de sessão    | Padrões de mercado para hardening do Express                                             |
| **express-rate-limit + rate-limit-redis** | Limite de requisições                     | Protege login, cadastro, uploads, chat etc.                                               | Contadores no `redis_cache`, compartilhados entre réplicas                               |
| **multer + file-type**                    | Upload de arquivos                        | Imagens de produto e CSV de importação, com verificação do tipo real do arquivo           | Arquivos ficam no volume `media` (`MEDIA_ROOT`), servidos por URL assinada               |
| **pino / pino-http**                      | Logger estruturado                        | Logs com `requestId`, `tenantId` e `userId`; segredos são mascarados                      | JSON em produção, `pino-pretty` em dev                                                   |

### Autenticação e autorização

| Tecnologia             | Papel no projeto                                                                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **jsonwebtoken (JWT)** | Access token de curta duração (`JWT_ACCESS_TTL`, padrão 15 min) em cookie `httpOnly`. Refresh token (`JWT_REFRESH_TTL_DAYS`, padrão 30 dias) rotacionado a cada uso e guardado com hash na coleção `refresh_tokens`. |
| **argon2**             | Hash das senhas (argon2id).                                                                                                                                                                                          |
| **CSRF double-submit** | Toda mutação (POST/PATCH/DELETE) exige o cabeçalho `X-CSRF-Token`, obtido em `GET /api/auth/csrf`. O frontend faz isso automaticamente.                                                                              |
| **RBAC próprio**       | Cada módulo declara papel → permissões em `backend/src/modules/<x>/permissions.ts`; as rotas usam `authorize('products:create')`. Detalhes na [seção 6](#6-perfis-de-acesso-e-permissões).                           |

Não há provedor externo de identidade (OAuth/SSO): a autenticação é toda implementada no próprio
backend.

### Banco de dados e cache

| Tecnologia                          | O que é                             | Papel no projeto                                                                                                                                            |
| ----------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MongoDB 8.0** (replica set `rs0`) | Banco de documentos                 | Todos os dados de negócio. Roda como replica set (mesmo com um nó) porque o projeto usa **transações** (ex.: cadastro cria empresa + usuário atomicamente). |
| **Redis 7.4 — `redis_queue`**       | Banco em memória com persistência   | Armazena as filas BullMQ. Configurado com `noeviction` para nunca descartar jobs.                                                                           |
| **Redis 7.4 — `redis_cache`**       | Banco em memória (sem persistência) | Cache, contadores de rate limit, canal Pub/Sub `app:events` e adapter do Socket.IO. Política `allkeys-lru`.                                                 |

São dois Redis separados de propósito: o cache pode descartar dados quando enche; as filas não.

### Filas e processamento assíncrono

| Tecnologia           | Papel no projeto                                                                                                                                                                                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BullMQ 5**         | Filas `ai`, `email`, `reports`, `imports` e `maintenance`. A api **nunca** executa trabalho pesado: grava uma `background_task`, enfileira e responde `202`. O `worker` processa; o `scheduler` agenda jobs periódicos (limpeza de tokens, de arquivos órfãos, de tarefas antigas e recuperação de respostas de chat travadas). |
| **Bull Board**       | Painel web das filas em `/admin/queues`, só para superadmin.                                                                                                                                                                                                                                                                    |
| **PDFKit + pdf-lib** | Geração do relatório PDF do catálogo (job `report.products-pdf`).                                                                                                                                                                                                                                                               |
| **csv-parse**        | Leitura do CSV na importação de produtos (job `import.products-csv`).                                                                                                                                                                                                                                                           |
| **Nodemailer**       | Envio de emails (job `email.send`). Em dev, o SMTP aponta para o **Mailpit**.                                                                                                                                                                                                                                                   |

### Comunicação em tempo real

| Tecnologia                       | Papel no projeto                                                                                                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Socket.IO 4.8**                | Envia ao navegador eventos como `notification:new`, `task:updated`, `product:changed`, `session:revoked` e os eventos do chat (`chat:message.status`, `.delta`, `.completed`, `.failed`). Só servidor → cliente; ações do usuário sempre vão por REST. |
| **@socket.io/redis-adapter**     | Permite várias réplicas da api compartilharem as salas de socket.                                                                                                                                                                                      |
| **Redis Pub/Sub (`app:events`)** | O worker publica eventos; a api os recebe e entrega ao socket do usuário/empresa certo.                                                                                                                                                                |

### Inteligência Artificial

| Tecnologia                                                                | Papel no projeto                                                                                                                            |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **OpenAI** (modelo `OPENAI_MODEL`, padrão `gpt-5.5-mini`)                 | LLM que gera as respostas do chat e o resumo do catálogo.                                                                                   |
| **LangChain.js v1** (`langchain`, `@langchain/openai`, `@langchain/core`) | Monta o agente (`createAgent`) e define as _tools_ que ele pode chamar.                                                                     |
| **LangGraph.js + MongoDBSaver**                                           | Executa o agente e guarda a memória de cada conversa nas coleções `checkpoints` e `checkpoint_writes` (thread = `tenantId:conversationId`). |

O agente tem 4 _tools_ que consultam o catálogo **da empresa do usuário** via `ProductService`:
`search_products`, `get_product_details`, `list_categories` e `get_catalog_stats`. Ele roda
**somente no worker** (fila `ai`).

> **Sobre RAG:** o projeto **não** usa RAG com embeddings, banco vetorial nem processamento de
> documentos. O agente busca dados estruturados no MongoDB por meio de _tools_ (function calling).
> Isso seria uma possível evolução, não algo implementado.

### Frontend

| Tecnologia                                                     | Papel no projeto                                                                                                       |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **React 19 + Vite 8**                                          | SPA; Vite serve em dev (porta 5173) com hot reload e faz proxy de `/api`, `/socket.io` e `/admin/queues` para a api.   |
| **React Router 7**                                             | Rotas em português (`/entrar`, `/produtos`, `/chat`, `/equipe`...) com guardas de autenticação e de permissão.         |
| **TanStack Query 5**                                           | Busca e cache dos dados da API; eventos de socket invalidam as queries para a tela se atualizar sozinha.               |
| **axios**                                                      | Cliente HTTP (`frontend/src/lib/api.ts`), com envio automático do token CSRF e renovação de sessão via refresh.        |
| **socket.io-client**                                           | Conexão de tempo real (`frontend/src/lib/socket.ts`).                                                                  |
| **Tailwind CSS v4**                                            | Estilos a partir dos tokens do design system (`design_system/design-system.html` → `frontend/src/styles/globals.css`). |
| **react-hook-form + @hookform/resolvers**                      | Formulários validados com os mesmos schemas Zod do backend.                                                            |
| **date-fns / date-fns-tz, lucide-react, clsx, tailwind-merge** | Datas em `America/Sao_Paulo`, ícones e utilitários de classes.                                                         |

Os componentes de interface são próprios (`frontend/src/components/ui`), sem biblioteca externa de
componentes.

### Infraestrutura e ferramentas

| Tecnologia                                  | Papel no projeto                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Docker + Docker Compose**                 | Sobe todo o ambiente de desenvolvimento (`docker-compose.yml`): banco, Redis, Mailpit, api, worker, scheduler e web.                  |
| **Docker Secrets (convenção `<VAR>_FILE`)** | Segredos chegam aos containers como arquivos em `/run/secrets/<NOME>`, nunca em variáveis. Em dev, os arquivos ficam em `./secrets/`. |
| **Docker Swarm + Traefik + Nginx**          | Produção (`docker-stack.yml`, `scripts/deploy.sh`). Fora do escopo deste README; veja [`docs/deploy.md`](docs/deploy.md).             |
| **Mailpit**                                 | Servidor SMTP falso de desenvolvimento; os emails enviados aparecem em http://localhost:8025.                                         |
| **ESLint 9 + Prettier 3**                   | Lint (inclui regras de arquitetura: só `config.ts` lê `process.env`, controller não importa model) e formatação.                      |
| **MkDocs Material**                         | Documentação em `docs/` (`mkdocs.yml`), exige Python.                                                                                 |
| **@faker-js/faker**                         | Geração de dados fictícios em pt-BR no script de seed.                                                                                |

---

## 3. Arquitetura

### Estrutura de diretórios

```text
mini-saas/
├── packages/shared/        # @mini-saas/shared — CONTRATO entre front e back
│   └── src/
│       ├── constants/      # papéis, permissões, filas, eventos de socket, códigos de erro
│       ├── schemas/        # schemas Zod de entrada (auth, products, chat...)
│       └── types/          # DTOs de resposta
├── backend/
│   ├── migrations/         # migrations migrate-mongo (índices)
│   └── src/
│       ├── server.ts       # entrypoint: api HTTP + Socket.IO
│       ├── worker.ts       # entrypoint: workers BullMQ (um por fila)
│       ├── scheduler.ts    # entrypoint: agenda jobs periódicos
│       ├── core/           # config, app (middlewares), mongo, redis, filas, socket, health, RBAC
│       ├── base/           # contexto de tenant (ALS), plugin Mongoose, erros, paginação, createProcessor
│       ├── modules/        # um diretório por domínio (veja abaixo)
│       └── scripts/        # seed, create-superadmin, migrate, wait-for-deps
├── frontend/
│   └── src/
│       ├── app/            # router, layouts, providers, socket provider
│       ├── components/ui/  # componentes de interface próprios
│       ├── features/       # auth, products, chat, notifications, tasks, team, settings, platform, landing
│       ├── lib/            # api (axios), socket, formatação, tema
│       └── styles/         # tokens do design system (globals.css)
├── docker/                 # Dockerfiles e entrypoints (api, web, mongo)
├── docs/                   # documentação técnica (MkDocs)
├── design_system/          # referência visual obrigatória (HTML)
├── scripts/                # dev-setup.mjs, deploy.sh, backup.sh, restore.sh
├── docker-compose.yml      # ambiente de desenvolvimento
├── docker-stack.yml        # produção (Swarm)
├── .env.example            # variáveis de ambiente (sem segredos)
└── PRD.md                  # fonte única de verdade dos requisitos
```

Módulos do backend (`backend/src/modules/`): `auth`, `tenants`, `users`, `invitations`,
`products`, `media`, `notifications`, `tasks`, `reports`, `ai`, `chat`, `emails`, `maintenance`,
`platform`. Cada um segue **routes → controller → service → model**, com `permissions.ts` quando
expõe rotas.

### Os três processos do backend

Os três usam o mesmo código (`backend/src`) e a mesma imagem Docker:

| Processo    | Arquivo        | Responsabilidade                                                                                                   |
| ----------- | -------------- | ------------------------------------------------------------------------------------------------------------------ |
| `api`       | `server.ts`    | Responde HTTP e Socket.IO. Nunca chama LLM, gera PDF, lê CSV ou envia email: só grava, enfileira e responde `202`. |
| `worker`    | `worker.ts`    | Um Worker BullMQ por fila. Único lugar onde o agente de IA roda.                                                   |
| `scheduler` | `scheduler.ts` | Só registra os jobs periódicos da fila `maintenance`; não processa jobs.                                           |

### Fluxo assíncrono (ex.: chat com IA)

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as api
  participant DB as MongoDB
  participant Q as redis_queue
  participant W as worker
  participant AI as OpenAI
  participant PS as redis_cache (Pub/Sub)
  FE->>API: POST /api/chat { message }
  API->>DB: grava pergunta + resposta "pending"
  API->>Q: enfileira job chat.reply (fila ai)
  API-->>FE: 202 Accepted
  Q->>W: entrega o job
  W->>W: restaura o contexto do tenant
  W->>AI: agente + histórico + tools
  AI-->>W: chama tool search_products
  W->>DB: consulta produtos (filtrados pelo tenant)
  AI-->>W: tokens da resposta
  W->>PS: publica chat:message.delta / completed
  PS->>API: evento
  API-->>FE: Socket.IO (texto aparece aos poucos)
  W->>DB: salva a resposta final
```

O mesmo padrão vale para relatório PDF, resumo por IA, importação CSV e envio de emails: a api
cria uma `background_task`, o worker atualiza o progresso e, ao terminar, cria uma notificação.

### Fluxo de autenticação

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as api
  participant DB as MongoDB
  FE->>API: GET /api/auth/csrf
  API-->>FE: cookie csrf_token + csrfToken
  FE->>API: POST /api/auth/login (X-CSRF-Token)
  API->>DB: busca usuário por email, confere argon2, empresa ativa
  API->>DB: grava refresh token (hash)
  API-->>FE: cookies httpOnly access_token + refresh_token
  FE->>API: GET /api/auth/me
  API-->>FE: { user, tenant, permissions }
  Note over FE,API: access token expira (15 min)
  FE->>API: POST /api/auth/refresh (cookie)
  API-->>FE: novos cookies (refresh rotacionado)
```

- Os tokens ficam em **cookies `httpOnly`**: o JavaScript da página não os lê. Em dev os cookies
  se chamam `access_token`, `refresh_token` e `csrf_token` (em produção ganham os prefixos
  `__Host-`/`__Secure-`).
- `GET /api/auth/me` devolve a lista de permissões do usuário; o frontend usa essa lista para
  esconder telas e botões. A **verificação real** é sempre no backend.
- Desativar um usuário, suspender a empresa ou trocar a senha encerra as sessões abertas e
  desconecta os sockets (evento `session:revoked`).

### Persistência e isolamento entre empresas

- Todos os documentos de negócio têm `tenantId`. Ele vem **somente do JWT** (guardado em um
  `AsyncLocalStorage`), nunca do corpo, da query ou de cabeçalhos.
- O plugin `backend/src/base/mongoose/tenant-plugin.ts` injeta `{ tenantId }` em toda query e
  falha se não houver contexto. Acessar um id de outra empresa retorna **404** (não 403).
- Coleções (índices criados pelas migrations): `tenants`, `users`, `refresh_tokens`,
  `password_reset_tokens`, `invitations`, `products`, `media_files`, `notifications`,
  `background_tasks`, `conversations`, `chat_messages`, `checkpoints`, `checkpoint_writes`, além
  de `changelog`/`changelog_lock` (controle do migrate-mongo).
- Preços são guardados em centavos (`priceCents`, inteiro, BRL); datas em UTC, exibidas em
  `America/Sao_Paulo`.
- Arquivos (imagens, CSVs, PDFs) ficam no volume Docker `media`, em `MEDIA_ROOT/{tenantId}/...`, e
  são baixados por URL assinada com validade (`MEDIA_SIGNED_URL_TTL_SECONDS`).

### Integrações externas

| Serviço       | Onde é usado                                        | Configuração                              |
| ------------- | --------------------------------------------------- | ----------------------------------------- |
| OpenAI        | worker (chat e resumo por IA)                       | `secrets/OPENAI_API_KEY` + `OPENAI_MODEL` |
| SMTP          | worker (emails)                                     | `SMTP_*`; em dev, Mailpit (sem senha)     |
| picsum.photos | só no seed: URLs de imagem ilustrativa dos produtos | nenhuma                                   |

---

## 4. Pré-requisitos

| Ferramenta                                              | Versão                                                                                       | Para quê                                                                 |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Git**                                                 | qualquer recente                                                                             | Clonar o repositório                                                     |
| **Docker** com **Docker Compose v2** (`docker compose`) | Compose com suporte a `healthcheck.start_interval` (Docker Desktop recente / Compose ≥ 2.20) | Rodar todo o ambiente                                                    |
| **Node.js**                                             | **24.x** (veja `.nvmrc`)                                                                     | Rodar `npm run dev:setup` e, opcionalmente, lint/typecheck/build no host |
| **npm**                                                 | ≥ 10 (vem com o Node 24)                                                                     | Scripts do monorepo                                                      |
| **Python 3 + pip** _(opcional)_                         | —                                                                                            | Só para a documentação MkDocs (`pip install -r docs/requirements.txt`)   |
| **Conta na OpenAI com créditos** _(opcional)_           | —                                                                                            | Só para testar o chat e o resumo do catálogo por IA                      |

Não é preciso instalar MongoDB nem Redis na máquina: eles rodam em containers.

**Windows:** recomenda-se WSL2. Fora do WSL2, o hot reload do frontend exige
`CHOKIDAR_USEPOLLING=true` no `.env`, e mudanças no backend podem exigir
`docker compose restart api worker scheduler`.

---

## 5. Configuração do ambiente de desenvolvimento

### 5.1. Clonar o projeto

```bash
git clone <url-do-repositorio> mini-saas
cd mini-saas
```

Opcional, mas recomendado (habilita lint, typecheck e autocompletar no editor):

```bash
npm install
```

### 5.2. Configurar variáveis de ambiente e segredos

O projeto separa **configuração** (arquivo `.env`) de **segredos** (arquivos em `./secrets/`).
Um único comando prepara os dois:

```bash
npm run dev:setup
```

O que ele faz (`scripts/dev-setup.mjs`):

1. Copia `.env.example` → `.env` (se `.env` ainda não existir).
2. Cria `./secrets/` com um arquivo por segredo, gerando valores aleatórios para senhas do Mongo e
   do Redis, keyfile do replica set e chaves de assinatura (JWT, CSRF, media).
3. Cria `secrets/OPENAI_API_KEY` e `secrets/SMTP_PASSWORD` **vazios** (você preenche se precisar).

É idempotente: não sobrescreve o que já existe. Para regenerar tudo use
`npm run dev:setup -- --force` (atenção: novas senhas do Mongo/Redis não batem com os volumes já
criados; veja [Limpar o ambiente](#limpar-o-ambiente)).

`.env` e `secrets/` estão no `.gitignore` e **nunca** devem ser commitados.

#### Principais variáveis do `.env`

Os valores do `.env.example` já funcionam em desenvolvimento; normalmente nada precisa ser
alterado.

| Variável                                              | Padrão em dev                           | Obrigatória | Significado                                                    |
| ----------------------------------------------------- | --------------------------------------- | ----------- | -------------------------------------------------------------- |
| `NODE_ENV`                                            | `development`                           | não         | `development` ou `production`                                  |
| `PORT`                                                | `3000`                                  | não         | Porta da api                                                   |
| `APP_URL`                                             | `http://localhost:5173`                 | **sim**     | URL do frontend (usada nos links dos emails)                   |
| `ALLOWED_HOSTS`                                       | `localhost,127.0.0.1,api`               | **sim**     | Hosts aceitos pela api (outros → `400 INVALID_HOST`)           |
| `CORS_ORIGINS`                                        | `http://localhost:5173`                 | **sim**     | Origens permitidas no CORS                                     |
| `LOG_LEVEL`                                           | `debug`                                 | não         | Nível de log                                                   |
| `MONGO_HOST`, `MONGO_DB`, `MONGO_APP_USER`            | `mongodb`, `mini_saas`, `mini_saas_app` | **sim**     | Conexão com o MongoDB                                          |
| `MONGO_REPLICA_SET`                                   | `rs0`                                   | não         | Nome do replica set                                            |
| `REDIS_QUEUE_HOST`, `REDIS_CACHE_HOST`                | `redis_queue`, `redis_cache`            | **sim**     | Hosts dos dois Redis                                           |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL_DAYS`              | `15m`, `30`                             | não         | Duração das sessões                                            |
| `MEDIA_MAX_UPLOAD_MB`, `IMPORT_MAX_UPLOAD_MB`         | `5`, `10`                               | não         | Limites de upload                                              |
| `OPENAI_MODEL`                                        | `gpt-5.5-mini`                          | não         | Modelo da OpenAI                                               |
| `AI_MAX_HISTORY_MESSAGES`                             | `20`                                    | não         | Mensagens anteriores enviadas ao agente                        |
| `CHAT_RATE_LIMIT_PER_MINUTE`                          | `20`                                    | não         | Envios ao chat por usuário/minuto                              |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`                 | `mailpit`, `1025`, ...                  | para emails | Servidor de email                                              |
| `WORKER_CONCURRENCY_AI`, `WORKER_CONCURRENCY_DEFAULT` | `3`, `5`                                | não         | Jobs simultâneos no worker                                     |
| `CHOKIDAR_USEPOLLING`                                 | `false`                                 | não         | `true` no Windows fora do WSL2 (hot reload do frontend)        |
| `VITE_*`                                              | ...                                     | não         | Configuração pública do frontend (nunca coloque segredos aqui) |

As variáveis `ACME_EMAIL`, `REGISTRY`, `IMAGE_TAG`, `BACKUP_DIR`, `BACKUP_RETENTION_DAYS` e
`DOMAIN` só são usadas em produção.

O backend valida tudo na subida (`backend/src/core/config.ts`). Se faltar algo, o container
encerra com uma mensagem como:

```text
Configuração inválida. Verifique as variáveis de ambiente:
  - APP_URL: ...
```

#### Segredos (`./secrets/`)

| Arquivo                                                                          | Gerado automaticamente | Uso                                                                               |
| -------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `MONGO_ROOT_PASSWORD`, `MONGO_APP_PASSWORD`, `MONGO_KEYFILE`                     | sim                    | Usuário root, usuário da aplicação e keyfile do replica set                       |
| `REDIS_QUEUE_PASSWORD`, `REDIS_CACHE_PASSWORD`                                   | sim                    | Senhas dos dois Redis                                                             |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CSRF_SECRET`, `MEDIA_SIGNING_SECRET` | sim                    | Assinatura de tokens, CSRF e URLs de arquivos                                     |
| `OPENAI_API_KEY`                                                                 | **não (vazio)**        | Chave da OpenAI — veja a [seção 7](#7-configurar-a-openai-e-testar-o-chat-com-ia) |
| `SMTP_PASSWORD`                                                                  | não (vazio)            | Senha SMTP (o Mailpit não exige)                                                  |

O `docker-compose.yml` monta cada arquivo em `/run/secrets/<NOME>` e define `<NOME>_FILE` para o
container; `config.ts` lê o arquivo. Quando o arquivo existe, **ele tem prioridade** sobre uma
variável de mesmo nome no `.env`.

### 5.3. Subir a infraestrutura com Docker

```bash
npm run dev        # equivale a: docker compose up --build
```

A primeira execução baixa imagens e instala dependências (alguns minutos). Para rodar em segundo
plano: `docker compose up --build -d`.

#### Containers

| Serviço       | Imagem              | Porta no host     | Responsabilidade                                                                                     |
| ------------- | ------------------- | ----------------- | ---------------------------------------------------------------------------------------------------- |
| `mongodb`     | `mongo:8.0`         | `127.0.0.1:27017` | Banco de dados. O healthcheck inicia o replica set `rs0` e cria o usuário da aplicação na 1ª subida. |
| `redis_queue` | `redis:7.4-alpine`  | —                 | Filas BullMQ (com persistência AOF)                                                                  |
| `redis_cache` | `redis:7.4-alpine`  | —                 | Cache, rate limit, Pub/Sub, adapter do Socket.IO                                                     |
| `mailpit`     | `axllent/mailpit`   | `127.0.0.1:8025`  | Captura os emails enviados (interface web)                                                           |
| `api`         | `mini-saas-api:dev` | `3000`            | Espera as dependências, **aplica as migrations** e sobe `server.ts` com hot reload                   |
| `worker`      | `mini-saas-api:dev` | —                 | Processa as filas (IA, emails, relatórios, importação, manutenção)                                   |
| `scheduler`   | `mini-saas-api:dev` | —                 | Agenda os jobs periódicos                                                                            |
| `web`         | `mini-saas-web:dev` | `5173`            | Vite dev server do frontend (proxy para a api)                                                       |

Volumes nomeados: `mongodb_data`, `mongodb_config`, `redis_queue_data` e `media`.

O código-fonte (`backend/src`, `packages/shared/src`, `frontend/src`...) é montado nos containers;
as dependências (`node_modules`) vêm da imagem. **Mudou dependências? Reconstrua a imagem.**

#### Verificar se está funcionando

```bash
docker compose ps                              # todos "running"; mongo/redis "healthy"
curl http://localhost:3000/api/health          # {"status":"ok"}
curl http://localhost:3000/api/health/ready    # {"status":"ok","mongo":"up","redisQueue":"up","redisCache":"up"}
```

Depois abra:

| Endereço                           | O que é                                 |
| ---------------------------------- | --------------------------------------- |
| http://localhost:5173              | Aplicação (landing page pública)        |
| http://localhost:5173/entrar       | Login                                   |
| http://localhost:8025              | Mailpit (emails enviados)               |
| http://localhost:5173/admin/queues | Bull Board (só com login de superadmin) |

#### Logs, parar, reiniciar e reconstruir

```bash
docker compose logs -f                     # todos os serviços
docker compose logs -f api worker          # só api e worker
docker compose logs --since 10m worker     # últimos 10 minutos do worker

docker compose stop                        # para os containers (mantém tudo)
docker compose start                       # inicia de novo
docker compose restart api worker scheduler

docker compose down                        # remove os containers (mantém os volumes/dados)
docker compose up --build -d               # reconstrói as imagens e sobe
docker compose build --no-cache api web    # rebuild completo, sem cache
docker compose up -d --build web           # necessário após mudar packages/shared (o web não monta o shared)
```

### 5.4. Preparar o banco de dados

Não há passo manual:

1. Na primeira subida, o healthcheck do `mongodb` (`docker/mongo/mongo-healthcheck.js`) executa
   `rs.initiate` e cria o usuário `MONGO_APP_USER` com a senha de `secrets/MONGO_APP_PASSWORD`.
2. O container `api` roda `npm run wait-for-deps` e em seguida `npm run migrate:up`, que aplica as
   migrations de `backend/migrations/` (criação de índices). Com várias réplicas, um lock garante
   que só uma aplica.

As coleções do MongoDB são criadas sob demanda; as migrations criam os **índices**.

#### Comandos de migration

```bash
docker compose exec api npm run migrate:status   # lista migrations aplicadas/pendentes
docker compose exec api npm run migrate:up       # aplica pendentes
docker compose exec api npm run migrate:down     # desfaz a última
npm run migrate:create -- <nome>                 # cria um arquivo novo em backend/migrations/ (no host)
```

#### Verificar as coleções

```bash
docker compose exec mongodb sh -c 'mongosh --quiet -u root -p "$(cat /run/secrets/MONGO_ROOT_PASSWORD)" --authenticationDatabase admin mini_saas --eval "db.getCollectionNames()"'
```

Depois do seed você deve ver `tenants`, `users`, `products`, `conversations`, `chat_messages` etc.
Para usar Compass ou mongosh no host, conecte em `localhost:27017` com `directConnection=true`.

#### Problemas comuns de conexão

- **api reinicia em loop na subida:** o Mongo ainda não ficou `healthy` (a primeira inicialização
  do replica set leva alguns segundos) ou uma migration falhou. Veja `docker compose logs api`.
- **`Authentication failed`:** os volumes foram criados com senhas antigas e `./secrets/` foi
  regenerado. Recrie os volumes (veja [Limpar o ambiente](#limpar-o-ambiente)).
- **Migration travada por lock:** o lock do migrate-mongo expira sozinho em 5 minutos.

### 5.5. Gerar dados fictícios (seed)

O projeto já tem um seed completo (`backend/src/scripts/seed.ts`), com dados reprodutíveis
(faker pt-BR com seed fixa).

```bash
docker compose exec api npm run seed
```

**O que é criado:**

- 3 empresas ativas — **Aurora Eletrônicos** (`aurora.demo`), **Café Serra Verde**
  (`serraverde.demo`), **Moda Litoral** (`litoral.demo`) — e 1 empresa **suspensa**, **Ponto Certo
  Ferramentas** (`pontocerto.demo`).
- Em cada empresa ativa: 1 owner, 1 admin e 3 membros (o `member3` desativado); a suspensa tem
  owner e `member1`.
- Convites pendentes e expirado, 15 a 25 produtos por empresa, conversas com o agente, tarefas
  (concluídas e com falha) e notificações, com datas nos últimos 180 dias.
- Fora de produção, um superadmin de demonstração.

**Credenciais de teste** (senha de **todos**: `Demo@12345`; a tabela completa é impressa ao final
do seed):

| Perfil            | Email                                        | Observação                                           |
| ----------------- | -------------------------------------------- | ---------------------------------------------------- |
| Superadmin        | `superadmin@mini-saas.demo`                  | Acessa `/plataforma`                                 |
| Owner             | `owner@aurora.demo`                          | Também `owner@serraverde.demo`, `owner@litoral.demo` |
| Admin             | `admin@aurora.demo`                          | idem nos outros domínios                             |
| Membro            | `member1@aurora.demo`, `member2@aurora.demo` | ativos                                               |
| Membro desativado | `member3@aurora.demo`                        | login recusado                                       |
| Empresa suspensa  | `owner@pontocerto.demo`                      | login bloqueado (empresa suspensa)                   |

**Opções:**

```bash
docker compose exec api npm run seed -- --reset                 # apaga os dados de domínio e recria
docker compose exec api npm run seed -- --tenants=5             # 5 empresas ativas (1–20)
docker compose exec api npm run seed -- --reset --products=50   # 50 produtos por empresa (1–200)
```

- Sem `--reset`, o seed recusa rodar se os dados de demonstração já existirem.
- `--reset` apaga empresas, usuários de empresa, produtos, arquivos, convites, conversas (incluindo
  a memória do agente), tarefas e notificações. **Superadmins são mantidos.**
- **Produção:** o seed é bloqueado com `NODE_ENV=production`, exceto com `--force` **e** a palavra
  `CONFIRMAR` digitada num terminal interativo. Nunca rode em um banco com clientes reais.

**Criar um superadmin próprio** (a senha é pedida no terminal, sem eco):

```bash
docker compose exec api npm run create-superadmin -- --email ops@exemplo.com --name "Operação"
```

Se o email já for de um superadmin, o script oferece redefinir a senha. Use `-it` se o terminal
não estiver interativo: `docker compose exec -it api ...`.

---

## 6. Perfis de acesso e permissões

O código define **quatro** papéis (`packages/shared/src/constants/roles.ts`):

- **Plataforma:** `superadmin` (campo `platformRole`; usuário sem empresa).
- **Empresa:** `owner` (proprietário), `admin` (administrador) e `member` (membro).

O que o pedido chama de "Admin" corresponde, no código, a **dois papéis**: o `owner` (quem criou a
empresa, com poder total sobre ela) e o `admin` (administrador delegado, com algumas limitações).
As permissões abaixo saem dos arquivos `backend/src/modules/*/permissions.ts` e das regras de
instância nos services.

### Super Admin (`superadmin`)

- **Responsabilidade:** operação da plataforma como um todo.
- **Nível de acesso:** não pertence a nenhuma empresa e **não acessa dados de negócio** (produtos,
  equipe, chat). Após o login vai para `/plataforma`.
- **Como administra:**
  - vê totais (empresas ativas/suspensas, usuários, produtos) e jobs por fila (`GET /api/platform/stats`);
  - lista as empresas com busca, filtro e ordenação (`GET /api/platform/tenants`);
  - **suspende ou reativa** uma empresa (`PATCH /api/platform/tenants/:id/status`). Suspender
    bloqueia o login da equipe, encerra as sessões e desconecta os sockets na hora;
  - acessa o monitor de filas **Bull Board** (`/admin/queues`), onde pode reprocessar ou remover jobs.
- **Exclusivo deste perfil:** `platform:tenants` e `platform:queues`.
- **Não implementado:** o superadmin **não cria empresas** nem gerencia os usuários/admins de uma
  empresa. Empresas nascem pelo autocadastro (`/cadastro`), e superadmins só são criados pelo
  script `create-superadmin` (ou pelo seed em dev).

### Admin da empresa (`owner` e `admin`)

**Owner** — criado no cadastro da empresa (não é convidável):

- gerencia o catálogo: criar, editar, excluir, importar CSV, enviar imagens;
- dispara relatório PDF e resumo do catálogo por IA;
- convida pessoas como `admin` ou `member`, reenvia e revoga convites;
- **altera o papel** de qualquer outro usuário (`users:update_role`) — inclusive promover a owner;
- ativa/desativa qualquer outro usuário;
- **edita os dados da empresa** em Configurações → Empresa (`tenant:update`).

**Admin** — mesmo acesso operacional do owner, **com limites** (verificados no service):

- só convida e gerencia convites de **membros**;
- só ativa/desativa **membros**;
- **não** altera papéis e **não** edita os dados da empresa (apenas visualiza).

Regras que valem para ambos: ninguém altera o próprio papel ou status, e a empresa nunca fica sem
um owner ativo. Desativar um usuário encerra todas as sessões dele.

> **Equipes e departamentos:** não existem no sistema. A organização é apenas por papel dentro
> da empresa. Seria uma funcionalidade nova.

### Membro (`member`)

- **Função:** uso operacional, sobretudo consulta.
- **Pode:** ver produtos e imagens, usar o chat com IA (apenas as próprias conversas), ver as
  próprias notificações e tarefas, ver os dados da empresa, editar o próprio perfil e trocar a
  senha.
- **Não pode:** criar/editar/excluir/importar produtos, enviar arquivos, gerar relatório ou resumo
  por IA, ver a equipe, convidar pessoas ou alterar a empresa. Tentativas pela API retornam `403`
  e o frontend esconde essas telas.

Observação: **nem o owner lê as conversas de chat de outras pessoas**; cada conversa pertence só a
quem a criou.

### Tabela comparativa

| Permissão (chave)                                                  |    Superadmin    | Owner |        Admin        | Membro |
| ------------------------------------------------------------------ | :--------------: | :---: | :-----------------: | :----: |
| Ver produtos (`products:read`)                                     |        —         |  ✅   |         ✅          |   ✅   |
| Criar/editar/excluir produtos (`products:create/update/delete`)    |        —         |  ✅   |         ✅          |   —    |
| Importar CSV (`products:import`)                                   |        —         |  ✅   |         ✅          |   —    |
| Enviar arquivos (`media:upload`)                                   |        —         |  ✅   |         ✅          |   —    |
| Ver arquivos (`media:read`)                                        |        —         |  ✅   |         ✅          |   ✅   |
| Relatório PDF (`reports:products_pdf`)                             |        —         |  ✅   |         ✅          |   —    |
| Resumo do catálogo por IA (`ai:catalog_summary`)                   |        —         |  ✅   |         ✅          |   —    |
| Chat com IA (`chat:use`)                                           |        —         |  ✅   |         ✅          |   ✅   |
| Ver equipe (`users:read`)                                          |        —         |  ✅   |         ✅          |   —    |
| Alterar papel (`users:update_role`)                                |        —         |  ✅   |          —          |   —    |
| Ativar/desativar usuário (`users:disable`)                         |        —         |  ✅   |   ✅ (só membros)   |   —    |
| Gerenciar convites (`invitations:manage`)                          |        —         |  ✅   | ✅ (só para membro) |   —    |
| Ver dados da empresa (`tenant:read`)                               |        —         |  ✅   |         ✅          |   ✅   |
| Editar dados da empresa (`tenant:update`)                          |        —         |  ✅   |          —          |   —    |
| Próprias notificações e tarefas (`notifications:own`, `tasks:own`) | ✅ (lista vazia) |  ✅   |         ✅          |   ✅   |
| Gerenciar empresas da plataforma (`platform:tenants`)              |        ✅        |   —   |          —          |   —    |
| Monitor de filas (`platform:queues`)                               |        ✅        |   —   |          —          |   —    |

---

## 7. Configurar a OpenAI e testar o chat com IA

> ⚠️ **Custos:** a API da OpenAI é cobrada **por uso (tokens)** e é **independente da assinatura
> do ChatGPT**. Ter ChatGPT Plus/Pro não dá créditos de API. Configure limites de gasto no painel
> da OpenAI.

### 7.1. Obter uma API Key

1. Crie uma conta (ou entre) em https://platform.openai.com.
2. Em **Billing**, adicione um meio de pagamento/créditos (sem créditos as chamadas falham com
   erro de cota).
3. Acesse https://platform.openai.com/api-keys e clique em **Create new secret key**.
4. Copie a chave (começa com `sk-`); ela só é mostrada uma vez.
5. Guarde-a com segurança (gerenciador de senhas). **Nunca** a coloque em código, no
   `.env.example`, em issues ou em commits.

### 7.2. Configurar o projeto

A chave é lida do **arquivo de segredo** `secrets/OPENAI_API_KEY` (convenção
`OPENAI_API_KEY_FILE`), montado **apenas no container `worker`** — o único que fala com a OpenAI.

Grave a chave no arquivo, sem quebra de linha extra (espaços nas pontas são removidos):

```bash
# Linux/macOS/WSL/Git Bash
printf '%s' 'sk-...sua-chave...' > secrets/OPENAI_API_KEY
```

```powershell
# PowerShell
Set-Content -NoNewline -Path secrets/OPENAI_API_KEY -Value 'sk-...sua-chave...'
```

> **Não** coloque `OPENAI_API_KEY=...` no `.env`: como o arquivo `secrets/OPENAI_API_KEY` existe
> (mesmo vazio), ele tem prioridade e a variável do `.env` seria ignorada. Além disso, o `.env` é
> carregado também pela api e pelo web, que não precisam da chave.

Recrie o worker para ele ler a chave nova (a configuração é lida só na inicialização):

```bash
docker compose up -d --force-recreate worker
```

Outras configurações (no `.env`, todas com padrão):

| Variável                     | Padrão         | Efeito                                          |
| ---------------------------- | -------------- | ----------------------------------------------- |
| `OPENAI_MODEL`               | `gpt-5.5-mini` | Modelo usado no chat e no resumo do catálogo    |
| `AI_MAX_HISTORY_MESSAGES`    | `20`           | Quantas mensagens anteriores vão para o modelo  |
| `CHAT_RATE_LIMIT_PER_MINUTE` | `20`           | Envios por usuário por minuto (excedeu → `429`) |
| `WORKER_CONCURRENCY_AI`      | `3`            | Respostas de IA processadas ao mesmo tempo      |

Limites fixos no código (`backend/src/modules/ai/llm.ts`): 800 tokens de saída por resposta do
chat, 1200 no resumo, timeout de 60 s por chamada e 2 retentativas do cliente. Se sua conta não
tiver acesso ao modelo padrão, ajuste `OPENAI_MODEL` para um modelo disponível e recrie o worker.

### 7.3. Testar o chat

1. Suba o ambiente: `npm run dev` (ou `docker compose up --build -d`).
2. Gere os dados: `docker compose exec api npm run seed` (o agente precisa de produtos para
   responder).
3. Acesse http://localhost:5173/entrar e entre com `member1@aurora.demo` / `Demo@12345` (qualquer
   owner, admin ou membro ativo serve; o superadmin **não** tem acesso ao chat).
4. Clique em **Chat** no menu (rota `/chat`). As conversas de exemplo do seed já aparecem na
   lateral, mas elas foram gravadas pelo seed — **não** provam que a OpenAI funciona.
5. Inicie uma nova conversa e pergunte, por exemplo: _"Qual o produto mais barato do catálogo?"_.
6. Resultado esperado: aparece um status ("pensando", "buscando produtos"), o texto surge aos poucos
   e, no fim, cards dos produtos citados.

Acompanhe no log do worker:

```bash
docker compose logs -f worker
```

Também dá para testar o **resumo do catálogo por IA** (owner/admin) e ver o job na fila `ai` pelo
Bull Board (`/admin/queues`, com o superadmin).

#### Identificar erros

Quando a chamada falha na última tentativa, o chat mostra _"Não consegui responder agora. Tente
novamente em instantes."_ e o log do worker traz o erro (a chave nunca é logada).

| Sintoma no log do worker                    | Causa                                           | Correção                                                                        |
| ------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `Configuração ausente: OPENAI_API_KEY`      | Arquivo `secrets/OPENAI_API_KEY` vazio          | Preencha o arquivo e recrie o worker                                            |
| Erro `401` (invalid api key)                | Chave errada, revogada ou com caracteres a mais | Gere outra chave; confira que o arquivo não tem aspas                           |
| Erro `429` com "quota"/"insufficient_quota" | Sem créditos ou limite de gasto atingido        | Adicione créditos em Billing                                                    |
| Erro `429` "rate limit"                     | Limite de requisições da sua conta              | Aguarde; o job é retentado automaticamente com backoff                          |
| Erro `404` / "model not found" / `403`      | Conta sem acesso ao modelo de `OPENAI_MODEL`    | Troque `OPENAI_MODEL` e recrie o worker                                         |
| Resposta presa em "Pensando..."             | Worker caiu durante a resposta                  | O job de manutenção `chat.stuck-recovery` marca a falha; use "Tentar novamente" |
| `429` no navegador ao enviar                | `CHAT_RATE_LIMIT_PER_MINUTE` excedido           | Aguarde 1 minuto                                                                |

Erros 4xx da OpenAI (exceto 408/409/429) não são retentados; falhas de rede, 5xx e timeouts seguem
o backoff da fila.

---

## 8. Fluxos principais de utilização

### Primeiro acesso de uma nova empresa

1. Em `/cadastro`, informe nome da empresa, seu nome, email e senha (8+ caracteres, com letra e
   número).
2. O sistema cria a empresa e o usuário **owner**, faz login e envia um email de boas-vindas
   (visível no Mailpit, http://localhost:8025).

### Convidar a equipe

1. Owner ou admin abre **Equipe** (`/equipe`) e convida um email como `admin` ou `member`.
2. O convidado recebe um email com o link `/convite?token=...` (válido por 7 dias, uso único). Em
   dev, abra o email no Mailpit.
3. Ele define nome e senha e entra direto na empresa. Quem enviou o convite recebe um email
   avisando que o convite foi aceito.

### Gerenciar o catálogo

- `/produtos`: lista com busca e filtros (todos os papéis).
- `/produtos/novo`, `/produtos/:id/editar`: cadastro e edição (owner/admin), com upload de imagem.
- `/produtos/importar`: baixe o modelo CSV, envie o arquivo e acompanhe a tarefa em `/tarefas`.
  O resultado mostra criados, atualizados e linhas com erro.
- Mudanças em produtos chegam em tempo real às outras pessoas da empresa (`product:changed`).

### Tarefas em segundo plano

Owner/admin dispara **relatório PDF** ou **resumo por IA** pelas ações do catálogo na tela de
Produtos. A tela de
**Tarefas** (`/tarefas`) mostra o progresso em tempo real; ao terminar, chega uma notificação com
link para `/tarefas/:id`, onde é possível baixar o PDF ou ler o resumo.

### Chat com IA

`/chat`: cada pessoa tem suas conversas; é possível renomear, excluir e "tentar novamente" uma
resposta que falhou. O agente só responde sobre produtos **ativos** da própria empresa.

### Conta e sessão

`/configuracoes/perfil`: nome, troca de senha (encerra as outras sessões), sair de todas as
sessões. `/esqueci-senha` envia um link de redefinição válido por 1 hora.

### Plataforma

Com `superadmin@mini-saas.demo`, acesse `/plataforma`: veja os totais, encontre "Ponto Certo
Ferramentas" (suspensa) e reative-a; depois `owner@pontocerto.demo` consegue entrar. O botão "Abrir
monitor de filas" leva ao Bull Board.

---

## 9. Comandos úteis

Rode na raiz do repositório.

### Ambiente

| Comando                                       | O que faz                                    |
| --------------------------------------------- | -------------------------------------------- |
| `npm run dev:setup`                           | Cria `.env` e `./secrets/*` (idempotente)    |
| `npm run dev`                                 | `docker compose up --build` (primeiro plano) |
| `docker compose up --build -d`                | Sobe em segundo plano                        |
| `docker compose ps`                           | Estado e saúde dos containers                |
| `docker compose stop` / `start`               | Para / inicia sem remover                    |
| `docker compose restart api worker scheduler` | Reinicia o backend                           |
| `docker compose down`                         | Remove containers (dados preservados)        |

### Logs

| Comando                                  | O que faz         |
| ---------------------------------------- | ----------------- |
| `docker compose logs -f`                 | Todos os serviços |
| `docker compose logs -f api worker`      | api e worker      |
| `docker compose logs --since 10m worker` | Janela de tempo   |

### Banco e dados

| Comando                                                                                | O que faz                                |
| -------------------------------------------------------------------------------------- | ---------------------------------------- |
| `docker compose exec api npm run migrate:status`                                       | Situação das migrations                  |
| `docker compose exec api npm run migrate:up`                                           | Aplica pendentes (a api já faz ao subir) |
| `docker compose exec api npm run migrate:down`                                         | Desfaz a última                          |
| `npm run migrate:create -- <nome>`                                                     | Cria nova migration                      |
| `docker compose exec api npm run seed`                                                 | Gera dados de demonstração               |
| `docker compose exec api npm run seed -- --reset`                                      | Apaga e recria os dados de demonstração  |
| `docker compose exec api npm run create-superadmin -- --email <email> --name "<nome>"` | Cria superadmin                          |

### Qualidade de código

| Comando                             | O que faz                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `npm run lint`                      | ESLint em todo o monorepo                                                   |
| `npm run lint:fix`                  | ESLint com correções automáticas                                            |
| `npm run format`                    | Prettier em todo o repositório                                              |
| `npm run typecheck`                 | `tsc` em todos os workspaces                                                |
| `npm run build`                     | Build de shared, backend e frontend                                         |
| `npm run docs:serve` / `docs:build` | Documentação MkDocs (exige Python + `pip install -r docs/requirements.txt`) |

Execute só em um workspace com `npm run <script> -w backend` (ou `-w frontend`,
`-w packages/shared`).

**Testes:** o projeto **não tem testes automatizados** (decisão registrada na PRD, §1.4/§30.2).
A validação é o gate `npm run lint && npm run typecheck && npm run build` mais a verificação
manual de cada funcionalidade. Adicionar testes seria uma melhoria futura.

### Reconstruir

| Comando                            | Quando usar                                      |
| ---------------------------------- | ------------------------------------------------ |
| `docker compose up --build -d`     | Após mudar dependências (`package.json`)         |
| `docker compose up -d --build web` | Após mudar `packages/shared` (o web não o monta) |
| `docker compose build --no-cache`  | Imagem corrompida / cache estranho               |

### Limpar o ambiente

```bash
docker compose down -v         # remove containers E volumes: apaga banco, filas e arquivos enviados
```

Depois de `down -v` você pode regenerar os segredos com segurança (`npm run dev:setup -- --force`)
e subir de novo; será preciso rodar o seed outra vez. Para limpar apenas os dados de negócio sem
recriar o banco, use `seed -- --reset`.

---

## 10. Solução de problemas

| Problema                                                                   | Causas prováveis                                                              | Diagnóstico e correção                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `docker compose up` falha com "secret ... not found" / arquivo inexistente | `npm run dev:setup` não foi executado                                         | Rode `npm run dev:setup` e suba de novo                                                                   |
| Container encerra com "Configuração inválida"                              | Variável obrigatória ausente ou mal formatada no `.env`                       | Leia a lista impressa; compare com `.env.example` (valores **sem aspas**)                                 |
| `mongodb` não fica `healthy`                                               | Primeira inicialização do replica set; keyfile/senhas divergentes dos volumes | `docker compose logs mongodb`; se os segredos foram regenerados, `docker compose down -v` e suba de novo  |
| api reinicia em loop                                                       | Dependências ainda não prontas, migration com erro                            | `docker compose logs api` (etapas `wait-for-deps` e `migrate`); o lock de migration expira em 5 min       |
| `/api/health/ready` retorna 503                                            | Mongo ou um Redis fora                                                        | O JSON mostra qual (`mongo`, `redisQueue`, `redisCache`); veja os logs desse serviço                      |
| "port is already allocated" (3000, 5173, 8025, 27017)                      | Outro processo usando a porta (ex.: Mongo local, outro Vite)                  | Libere a porta ou altere o mapeamento `ports` no `docker-compose.yml` localmente                          |
| `400 INVALID_HOST`                                                         | Acesso por um host fora de `ALLOWED_HOSTS`                                    | Use `localhost` ou adicione o host ao `ALLOWED_HOSTS`                                                     |
| Login retorna `401 INVALID_CREDENTIALS`                                    | Senha errada, seed não executado, usuário desativado (`member3`)              | Rode o seed; use `Demo@12345`                                                                             |
| `403 TENANT_SUSPENDED`                                                     | Empresa suspensa (ex.: `pontocerto.demo`)                                     | Reative em `/plataforma` com o superadmin                                                                 |
| `403 CSRF_INVALID` em toda mutação                                         | Cookie CSRF de outra sessão ou `CSRF_SECRET` trocado                          | Recarregue a página; limpe os cookies de `localhost`                                                      |
| `429` no login                                                             | Mais de 10 tentativas com falha em 15 min                                     | Aguarde a janela                                                                                          |
| Frontend carrega, mas chamadas à API falham                                | api fora do ar; acesso direto à porta 3000 em vez da 5173                     | Use sempre http://localhost:5173 (o Vite faz o proxy); `docker compose logs web api`                      |
| Notificações/tarefas não atualizam em tempo real                           | Socket desconectado ou `redis_cache` fora                                     | Console do navegador (aba Network → WS `/socket.io`); `docker compose logs api`                           |
| Tarefa parada em "Na fila"                                                 | worker parado ou fila pausada                                                 | `docker compose logs worker`; Bull Board                                                                  |
| Chat responde "Não consegui responder agora"                               | Chave OpenAI ausente/inválida, sem créditos, modelo indisponível              | Veja a [tabela da seção 7](#identificar-erros)                                                            |
| Emails não chegam                                                          | Em dev eles **não** saem para a internet                                      | Abra o Mailpit em http://localhost:8025; `docker compose logs worker`                                     |
| Mudança no código não aparece (Windows)                                    | File watching sem polling fora do WSL2                                        | `CHOKIDAR_USEPOLLING=true` no `.env` (frontend) e `docker compose restart api worker scheduler` (backend) |
| Mudança em `packages/shared` não aparece no frontend                       | O container `web` não monta o shared                                          | `docker compose up -d --build web`                                                                        |

Todo erro da API traz um `requestId` no corpo (`{ error: { code, message, requestId } }`); busque-o
nos logs da api para achar a requisição.

---

## 11. Boas práticas de desenvolvimento

### Organização e convenções

- **Leia a PRD antes de mexer**: `PRD.md` é a fonte única de verdade; decisões ficam na §2.
- Código e identificadores em **inglês**; interface, mensagens de erro e documentação em
  **português**.
- Prettier: aspas simples, `printWidth: 100`. Rode `npm run format`.
- Backend em camadas **routes → controller → service → model**; controller nunca importa model
  (regra de ESLint). Permissão de papel em `modules/<x>/permissions.ts` + `authorize()` na rota;
  regras de "dono do recurso" ficam no service.
- Frontend: rotas visíveis em português, cada feature em `src/features/<x>/` com `api/`, `hooks/` e
  query keys centralizadas; use só componentes de `src/components/ui` e os tokens do design system
  (camada semântica, ex.: `text-fg`, `text-accent`).

### Criar uma funcionalidade nova (resumo)

1. Schema Zod de entrada e DTO em `packages/shared` (schemas `.strict()`).
2. Model (com o plugin de tenant), service, controller e routes no módulo do backend.
3. Permissão em `permissions.ts` e `authorize('...')` na rota; rate limit se for sensível.
4. Trabalho pesado? Enfileire um job e processe no worker com `createProcessor`.
5. Índices novos: declare no schema **e** crie uma migration.
6. Documente a rota em `docs/api.md`.
7. Frontend: api + hooks + página com estados de carregamento, vazio e erro.

### Multi-tenancy (regra de ouro)

- Nunca aceite `tenantId` vindo do cliente; ele sai do JWT.
- Nunca desligue o filtro de tenant (`runAsPlatform()` / `setOptions({ platform: true })`) fora
  dos casos previstos (login/refresh/reset, scripts, manutenção, `/api/platform/*`), e sempre com
  comentário justificando.
- `$lookup` em aggregate precisa filtrar `tenantId` (`tenantLookup()`); chaves de cache usam o
  prefixo `t:{tenantId}:`.

### Migrations

- `npm run migrate:create -- <nome>` gera o arquivo em `backend/migrations/`; implemente `up` e
  `down` (idempotente).
- Use `createIndexes()`, nunca `syncIndexes()`; `autoIndex` está desligado.
- Aplique com `docker compose exec api npm run migrate:up` (ou reinicie a api).

### Novas variáveis de ambiente

1. Adicione ao schema em `backend/src/core/config.ts` (único lugar que lê `process.env`).
2. Documente em `.env.example` com um valor de desenvolvimento.
3. Se for segredo: inclua em `SECRET_KEYS` no `config.ts`, em `scripts/dev-setup.mjs`, nos blocos
   `secrets` do `docker-compose.yml`/`docker-stack.yml` e use a variável `<NOME>_FILE`. Nunca
   coloque o valor no `.env`.
4. Variáveis do frontend precisam do prefixo `VITE_` e **nunca** podem conter segredos (vão para o
   navegador).

### Antes de commitar

```bash
npm run lint && npm run typecheck && npm run build
```

Não há suíte de testes: faça também a verificação manual da funcionalidade alterada.

### Dados sensíveis

- Nunca versione `.env`, `secrets/`, chaves ou dumps de banco (já estão no `.gitignore`).
- Não logue senhas, tokens ou conteúdo de mensagens; o logger já mascara cabeçalhos e cookies.
- Use os dados do seed (fictícios) para testes, nunca dados reais de clientes.

---

## 12. Checklist de primeiro acesso

- [ ] Repositório clonado (`git clone` + `cd mini-saas`).
- [ ] Node 24 instalado (`node -v`) e `npm install` executado.
- [ ] Variáveis e segredos gerados (`npm run dev:setup` → existem `.env` e `secrets/`).
- [ ] Docker iniciado (`docker info` responde).
- [ ] Containers funcionando (`npm run dev`; `docker compose ps` sem erros).
- [ ] Banco inicializado (`curl http://localhost:3000/api/health/ready` → todos `up`).
- [ ] Migrations executadas (`docker compose exec api npm run migrate:status`).
- [ ] Dados fictícios gerados (`docker compose exec api npm run seed`).
- [ ] Login realizado em http://localhost:5173/entrar com `owner@aurora.demo` / `Demo@12345`.
- [ ] Perfis compreendidos (testei também `member1@aurora.demo` e `superadmin@mini-saas.demo`).
- [ ] API Key da OpenAI gravada em `secrets/OPENAI_API_KEY` e worker recriado.
- [ ] Chat com IA testado: nova pergunta em `/chat` respondida, sem erros em
      `docker compose logs worker`.

---

Documentação complementar em [`docs/`](docs/): [arquitetura](docs/arquitetura.md),
[multi-tenant](docs/multi-tenant.md), [segurança](docs/seguranca.md), [API](docs/api.md),
[filas](docs/filas.md), [tempo real](docs/tempo-real.md), [agente de IA](docs/agente-ia.md),
[frontend](docs/frontend.md), [operação](docs/operacao.md), [deploy](docs/deploy.md) e
[backup e restore](docs/backup-restore.md).

---
💡 Um aprendizado importante:
A IA não substitui a engenharia. Quando combinada com requisitos bem definidos, contexto arquitetural e execução organizada, torna-se uma poderosa ferramenta de desenvolvimento.
A IA acelera. A arquitetura sustenta. A engenharia transforma ideias em produtos
