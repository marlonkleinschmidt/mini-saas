# API REST

Base `/api`, JSON UTF-8, datas ISO 8601 em UTC. Contratos completos na §14 do `PRD.md`; esta página
lista o que já está implementado.

## Convenções

| Situação           | Resposta                                                        |
| ------------------ | --------------------------------------------------------------- |
| Recurso único      | `200 { data }`                                                  |
| Criação            | `201 { data }`                                                  |
| Tarefa enfileirada | `202 { data: { task } }`                                        |
| Sem conteúdo       | `204`                                                           |
| Lista              | `200 { data: [], meta: { page, pageSize, total, totalPages } }` |
| Erro               | `{ error: { code, message, details?, requestId } }`             |

- `message` sempre em pt-BR; `details` é uma lista `{ field, message }` (campos do body sem prefixo;
  de `query`/`params` com prefixo, ex.: `query.page`).
- Erros 5xx nunca trazem detalhes: o `requestId` (também no header `X-Request-Id`) localiza o log.
- Envie `X-Request-Id` (UUID) para correlacionar a requisição; valores inválidos são substituídos.
- Hosts fora de `ALLOWED_HOSTS` recebem `400 INVALID_HOST`; rotas inexistentes, `404 NOT_FOUND`.

### Listagens

Query comum: `page` (≥ 1, padrão 1), `pageSize` (1–100, padrão 20), `sort` (campo permitido pelo
recurso; prefixo `-` = decrescente) e `q` (busca, 1–100 caracteres). Campo de ordenação fora da
allowlist ou parâmetro desconhecido → `400 VALIDATION_ERROR`.

## Health

Públicas, sem host check, CSRF ou rate limit.

| Método | Rota                | Resposta                                                                                                                           |
| ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`       | `200 { status: 'ok' }` sem I/O; `503` durante o graceful shutdown (em produção, inclusive nos 12 s de drenagem antes de fechar)    |
| GET    | `/api/health/ready` | `200 { status: 'ok', mongo, redisQueue, redisCache }` (`'up'`); `503` com `status: 'error'` se alguma dependência estiver `'down'` |

## Sessão, cookies e CSRF

A sessão usa cookies `httpOnly` (nunca `Authorization`). Em produção os nomes levam os prefixos
`__Host-`/`__Secure-`; em desenvolvimento (http) ficam sem prefixo e sem `Secure`.

| Cookie                   | Conteúdo                                           | Path        | Expiração |
| ------------------------ | -------------------------------------------------- | ----------- | --------- |
| `__Host-access_token`    | JWT HS256 `{ sub, tid?, role?, prole?, ver, sid }` | `/`         | 15 min    |
| `__Secure-refresh_token` | token opaco (só o sha256 fica no banco)            | `/api/auth` | 30 dias   |
| `__Host-csrf_token`      | token CSRF assinado, legível pelo JS               | `/`         | 30 dias   |

- **CSRF**: toda mutação (`POST`, `PUT`, `PATCH`, `DELETE`) exige o header `X-CSRF-Token` com o
  mesmo valor do cookie `csrf_token`; o token é assinado para a sessão atual (`sid` = família do
  refresh) ou para a sessão anônima antes do login. Sem access token (ex.: expirado) e com um
  refresh válido, `GET /api/auth/csrf` assina para a família do refresh, e as rotas públicas de
  `/api/auth` aceitam esse token ou o anônimo. Falha → `403 CSRF_INVALID`: chame
  `GET /api/auth/csrf` e repita a requisição. Login, register e refresh devolvem um CSRF novo.
- **Refresh**: em `401 UNAUTHENTICATED`, chame `POST /api/auth/refresh` uma única vez e repita a
  requisição. Cada refresh rotaciona o token; reapresentar um token já usado revoga toda a sessão
  (e invalida os access tokens do usuário). Refresh inválido limpa os cookies da sessão.
- Empresa suspensa → `403 TENANT_SUSPENDED` em qualquer rota autenticada e no login/refresh.

## Auth

🌐 = pública. As demais exigem sessão (rate limit de 300 req/min por usuário).

| Método | Rota                              | Body                                     | Resposta                                                                                       |
| ------ | --------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/api/auth/csrf` 🌐               | —                                        | `200 { data: { csrfToken } }` + cookie                                                         |
| POST   | `/api/auth/register` 🌐           | `{ companyName, name, email, password }` | `201 { data: { user, tenant } }` + cookies — cria a empresa e o usuário `owner`                |
| POST   | `/api/auth/login` 🌐              | `{ email, password }`                    | `200 { data: { user, tenant } }` + cookies; credenciais erradas → `401 INVALID_CREDENTIALS`    |
| POST   | `/api/auth/refresh` 🌐            | — (cookie)                               | `200 { data: { user, tenant } }` + cookies rotacionados                                        |
| POST   | `/api/auth/logout`                | —                                        | `204` (revoga a sessão atual e limpa os cookies)                                               |
| POST   | `/api/auth/logout-all`            | —                                        | `204` (revoga todas as sessões e invalida todos os access tokens)                              |
| GET    | `/api/auth/me`                    | —                                        | `200 { data: { user, tenant, permissions } }`                                                  |
| PATCH  | `/api/auth/me`                    | `{ name }`                               | `200 { data: user }`                                                                           |
| POST   | `/api/auth/change-password`       | `{ currentPassword, newPassword }`       | `204` (revoga as outras sessões; a atual recebe um novo access token)                          |
| POST   | `/api/auth/forgot-password` 🌐    | `{ email }`                              | `202 { data: { message } }` — sempre a mesma resposta, exista ou não a conta                   |
| POST   | `/api/auth/reset-password` 🌐     | `{ token, newPassword }`                 | `204` (revoga todas as sessões); token inválido, expirado ou já usado → `400` no campo `token` |
| GET    | `/api/auth/invitations/:token` 🌐 | —                                        | `200 { data: { email, role, tenantName, expiresAt } }`; inválido/expirado → `404`              |
| POST   | `/api/auth/invitations/accept` 🌐 | `{ token, name, password }`              | `201 { data: { user, tenant } }` + cookies — cria o usuário na empresa do convite              |

- `user`: `{ id, name, email, role, platformRole, status, lastLoginAt, createdAt }`;
  `tenant`: `{ id, name, slug, status }` (`null` para o superadmin).
- Senha: 8–128 caracteres, com ao menos uma letra e um número. Email é normalizado em minúsculas e
  é único em toda a plataforma (`409 CONFLICT` no register se já existir).
- `permissions` lista as chaves da matriz RBAC (§13 da PRD) do papel do usuário.
- Links de redefinição de senha (`/redefinir-senha?token=...`) valem 1 hora e convites
  (`/convite?token=...`) valem 7 dias; ambos são de uso único. Pedir uma nova redefinição invalida
  os links anteriores; reenviar um convite invalida o link anterior do convite.
- Troca e redefinição de senha enviam um alerta de segurança por email.

### Rate limits

| Rota                                | Janela | Limite | Chave                                        |
| ----------------------------------- | ------ | ------ | -------------------------------------------- |
| `POST /api/auth/login`              | 15 min | 10     | IP + email (só tentativas que falham contam) |
| `POST /api/auth/register`           | 1 h    | 5      | IP                                           |
| `POST /api/auth/refresh`            | 1 min  | 30     | IP                                           |
| `POST /api/auth/forgot-password`    | 1 h    | 5      | IP + email                                   |
| `POST /api/auth/reset-password`     | 15 min | 10     | IP                                           |
| `POST /api/auth/invitations/accept` | 15 min | 10     | IP                                           |
| `POST /api/chat` e retry do chat    | 1 min  | 20\*   | usuário                                      |
| Uploads e disparos de tarefas\*\*   | 1 min  | 10     | usuário                                      |
| Rotas autenticadas                  | 1 min  | 300    | usuário                                      |

Excedido → `429 RATE_LIMITED` com o header `Retry-After` (segundos). \* `CHAT_RATE_LIMIT_PER_MINUTE`.
\*\* `POST /api/media`, `POST /api/products/import`, `POST /api/reports/products-pdf` e
`POST /api/ai/catalog-summary` dividem o mesmo limite.

## Empresa

| Método | Rota          | Permissão       | Body       | Resposta                                                               |
| ------ | ------------- | --------------- | ---------- | ---------------------------------------------------------------------- |
| GET    | `/api/tenant` | `tenant:read`   | —          | `200 { data: { id, name, slug, status, stats: { users, products } } }` |
| PATCH  | `/api/tenant` | `tenant:update` | `{ name }` | `200 { data: { id, name, slug, status } }` (somente owner)             |

A empresa é sempre a da sessão.

## Equipe

| Método | Rota                    | Permissão           | Body/Query                                                                                          | Resposta        |
| ------ | ----------------------- | ------------------- | --------------------------------------------------------------------------------------------------- | --------------- |
| GET    | `/api/users`            | `users:read`        | `q` (nome/email), `role`, `status`, `sort` ∈ `name`, `createdAt`, `lastLoginAt`, `page`, `pageSize` | lista de `user` |
| GET    | `/api/users/:id`        | `users:read`        | —                                                                                                   | `user`          |
| PATCH  | `/api/users/:id/role`   | `users:update_role` | `{ role: 'owner'                                                                                    | 'admin'         | 'member' }` | `user` |
| PATCH  | `/api/users/:id/status` | `users:disable`     | `{ status: 'active'                                                                                 | 'disabled' }`   | `user`      |

Regras: ninguém altera o próprio papel nem o próprio status (`403`); admin só ativa/desativa
`member` (`403`); a empresa precisa manter ao menos um owner ativo (`409 CONFLICT`). Desativar um
usuário encerra todas as sessões dele; mudanças de papel valem na próxima requisição. Usuário de
outra empresa → `404`.

## Convites

| Método | Rota                          | Permissão            | Body/Query                   | Resposta                                               |
| ------ | ----------------------------- | -------------------- | ---------------------------- | ------------------------------------------------------ |
| GET    | `/api/invitations`            | `invitations:manage` | `status`, `page`, `pageSize` | lista de `invitation`                                  |
| POST   | `/api/invitations`            | `invitations:manage` | `{ email, role: 'admin'      | 'member' }`                                            | `201 { data: invitation }` (email enviado) |
| POST   | `/api/invitations/:id/resend` | `invitations:manage` | —                            | `200 { data: invitation }` (novo link, nova expiração) |
| DELETE | `/api/invitations/:id`        | `invitations:manage` | —                            | `204` (status `revoked`)                               |

- `invitation`: `{ id, email, role, status, expiresAt, invitedBy: { id, name } | null, createdAt }`;
  `status` ∈ `pending`, `accepted`, `revoked`, `expired` (pendente com prazo vencido aparece como
  `expired`).
- Admin só convida e gerencia convites de `member` (`403`). Email que já tem conta ou com convite
  pendente na empresa → `409 CONFLICT` no campo `email`. Convite aceito não pode ser revogado nem
  reenviado (`409`).

## Produtos

| Método | Rota                       | Permissão         | Body/Query                                                                                                                               | Resposta                          |
| ------ | -------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| GET    | `/api/products`            | `products:read`   | `q`, `category`, `status`, `minPriceCents`, `maxPriceCents`, `sort` ∈ `name`, `priceCents`, `createdAt`, `updatedAt`, `page`, `pageSize` | lista de `product`                |
| GET    | `/api/products/categories` | `products:read`   | —                                                                                                                                        | `200 { data: [{ name, count }] }` |
| GET    | `/api/products/:id`        | `products:read`   | —                                                                                                                                        | `product`                         |
| POST   | `/api/products`            | `products:create` | `ProductInput`                                                                                                                           | `201 { data: product }`           |
| PATCH  | `/api/products/:id`        | `products:update` | qualquer subconjunto de `ProductInput`                                                                                                   | `product`                         |
| DELETE | `/api/products/:id`        | `products:delete` | —                                                                                                                                        | `204` (exclusão definitiva)       |

- `ProductInput`: `name` (2–160), `description` (até 5000, padrão vazio), `priceCents` (inteiro de
  0 a 100.000.000), `category` (2–80), `sku` (1–60 ou `null`), `stock` (inteiro ≥ 0 ou `null`),
  `status` (`active`, padrão, ou `archived`), `imageUrl` (https ou `null`) e `imageFileId` (id de um
  upload ou `null`). Campos extras, inclusive `tenantId`, → `400`.
- `product`: `id`, `name`, `description`, `priceCents`, `currency` (`BRL`), `category`, `sku`,
  `stock`, `status`, `image` (`{ url, source }` com `source` = `upload` ou `external`, ou `null`),
  `createdAt`, `updatedAt` e `createdBy` (`{ id, name }` ou `null`). Preço sempre em centavos
  (formatação no frontend). Com `imageFileId`, a imagem enviada tem precedência sobre `imageUrl` e
  `image.url` é uma URL assinada (ver Arquivos).
- `owner` e `admin` criam, editam e excluem; `member` só consulta (`403` nas mutações). Produto de
  outra empresa → `404`. SKU repetido na empresa → `409 CONFLICT` no campo `sku`. `imageFileId`
  inexistente, de outra empresa ou que não seja imagem de produto → `400` no campo `imageFileId`.
- Busca `q`: com 3 ou mais caracteres usa o índice de texto (nome, categoria e descrição, com
  radicais do português) e, sem `sort`, ordena por relevância; com 1–2 caracteres busca nomes que
  começam pelo termo, sem diferenciar maiúsculas nem acentos. `category` ignora maiúsculas e acentos. `minPriceCents` > `maxPriceCents` →
  `400`. Sem `sort`, a lista vem do mais recente para o mais antigo.
- `categories` agrupa por categoria (sem diferenciar maiúsculas/acentos), em ordem alfabética.

### Importação CSV

| Método | Rota                            | Permissão         | Body                                | Resposta                 |
| ------ | ------------------------------- | ----------------- | ----------------------------------- | ------------------------ |
| GET    | `/api/products/import/template` | `products:import` | —                                   | arquivo `text/csv`       |
| POST   | `/api/products/import`          | `products:import` | `multipart/form-data`: `file` (CSV) | `202 { data: { task } }` |

- Só `owner` e `admin`. Arquivo `.csv` em UTF-8 (com ou sem BOM), até `IMPORT_MAX_UPLOAD_MB`
  (padrão 10 MB) e 10.000 linhas; binário, outra extensão ou outra codificação → `415`; acima do
  tamanho → `413`. O arquivo é guardado como privado e processado na fila `imports`.
- Cabeçalho obrigatório na primeira linha, separador `,` ou `;` (detectado pelo cabeçalho). Colunas:
  `name`, `price`, `category` (obrigatórias), `description`, `sku`, `stock`, `status`
  (`active`/`ativo` ou `archived`/`arquivado`) e `imageUrl` (https). Preço em reais: `1234,56` ou
  `1234.56`. Coluna desconhecida, repetida ou obrigatória ausente, arquivo vazio, mais de 10.000
  linhas ou CSV malformado → a tarefa falha sem gravar nada, com a mensagem do problema.
- Linhas com `sku` já existente na empresa atualizam o produto; as demais são criadas. Linhas
  inválidas são puladas e listadas em `result.stats.errors` (`{ line, message }`, até 100, com a
  linha do arquivo e a mensagem `Coluna X: ...`); as válidas são gravadas em lotes de 500.
- O mesmo arquivo (mesmo conteúdo) enviado de novo em 1 minuto devolve a mesma tarefa.
- O modelo (`modelo-importacao-produtos.csv`) tem BOM UTF-8, para o Excel abrir com acentos.

## Arquivos (media)

| Método | Rota                        | Permissão                 | Body/Query                                          | Resposta                                   |
| ------ | --------------------------- | ------------------------- | --------------------------------------------------- | ------------------------------------------ |
| POST   | `/api/media`                | `media:upload`            | `multipart/form-data`: `file`, `kind=product_image` | `201 { data: media }`                      |
| GET    | `/api/media/:id`            | `media:read`              | —                                                   | `media`                                    |
| GET    | `/api/media/:id/signed-url` | `media:read`              | `disposition` ∈ `inline` (padrão), `attachment`     | `{ data: { url, expiresAt } }`             |
| GET    | `/api/media/:id/content`    | `media:read` + assinatura | `exp`, `disp`, `sig` (vindos da URL assinada)       | conteúdo do arquivo                        |
| DELETE | `/api/media/:id`            | dono ou owner/admin       | —                                                   | `204`; arquivo vinculado a produto → `409` |

- `media`: `{ id, originalName, mimeType, sizeBytes, kind, visibility, createdAt }`.
- Upload: imagens JPEG, PNG ou WebP até `MEDIA_MAX_UPLOAD_MB` (padrão 5 MB). O tipo é conferido
  pelo conteúdo do arquivo (não pela extensão): outro tipo, SVG ou HTML → `415 UNSUPPORTED_FILE_TYPE`;
  acima do limite → `413 FILE_TOO_LARGE`. Limite de 10 uploads por minuto por usuário. Para usar a
  imagem, envie o `id` como `imageFileId` do produto; uploads sem produto (ou cuja imagem foi
  trocada/excluída) ficam marcados como órfãos para a limpeza automática.
- O conteúdo nunca é público: só sai por `/content` com uma URL assinada **e** a sessão do mesmo
  usuário que a gerou (o navegador envia o cookie em `<img>` e downloads da mesma origem). URL de
  outro usuário, alterada ou expirada → `403`; sem sessão → `401`. As URLs valem entre 15 e 20
  minutos (`MEDIA_SIGNED_URL_TTL_SECONDS` arredondado para reaproveitar o cache do navegador).
- A resposta de `/content` traz `Content-Type` do arquivo, `Content-Disposition` com o nome original,
  `Cache-Control: private` e aceita `Range` (`206`).
- Imagens de produto são visíveis para toda a empresa. Arquivos `private` (relatórios PDF e CSVs
  importados) só para quem os criou e para owner/admin.

## Notificações

Sempre do usuário da sessão (`notifications:own`, todos os papéis); id de outro usuário → `404`.

| Método | Rota                              | Query/Body                               | Resposta                |
| ------ | --------------------------------- | ---------------------------------------- | ----------------------- |
| GET    | `/api/notifications`              | `unread=true\|false`, `page`, `pageSize` | lista de `notification` |
| GET    | `/api/notifications/unread-count` | —                                        | `{ data: { count } }`   |
| PATCH  | `/api/notifications/:id/read`     | —                                        | `notification`          |
| POST   | `/api/notifications/read-all`     | —                                        | `204`                   |

- `notification`: `{ id, type, title, body, link, data, readAt, createdAt }`; `type` ∈
  `task.completed`, `task.failed`, `invitation.accepted`, `system`; `link` é uma rota do frontend.
- Ordem: mais recentes primeiro. Notificações são apagadas automaticamente após 180 dias.
- Criar ou marcar como lida emite `notification:new`/`notification:unread-count` para todas as abas
  do usuário (ver [Tempo real](tempo-real.md)).

## Chat com o agente de IA

Conversas e mensagens são sempre do usuário da sessão (`chat:use`: owner, admin e member; nem o
owner lê conversas de outros). Id de outro usuário ou empresa → `404`.

| Método | Rota                                   | Query/Body                                     | Resposta                                                         |
| ------ | -------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| POST   | `/api/chat`                            | `{ message (1–2000), conversationId? }`        | `202 { data: { conversation, userMessage, assistantMessage } }`  |
| GET    | `/api/chat/conversations`              | `page`, `pageSize`, `q` (título)               | lista de `conversation`                                          |
| GET    | `/api/chat/conversations/:id`          | —                                              | `conversation`                                                   |
| PATCH  | `/api/chat/conversations/:id`          | `{ title (1–120) }`                            | `conversation`                                                   |
| DELETE | `/api/chat/conversations/:id`          | —                                              | `204` (apaga mensagens e a memória do agente)                    |
| GET    | `/api/chat/conversations/:id/messages` | `before` (cursor ISO), `limit` (1–50, pad. 30) | `{ data: message[], meta: { hasMore, nextCursor } }`             |
| POST   | `/api/chat/messages/:id/retry`         | —                                              | `202 { data: message }` (só resposta do assistente com `failed`) |

- `POST /api/chat` não espera o agente: grava a pergunta e a resposta `pending`, enfileira o job
  `chat.reply` e responde `202`. A resposta chega pelos eventos `chat:message.*`
  ([Tempo real](tempo-real.md)) e também pode ser lida em `.../messages`. Sem `conversationId`
  cria uma conversa com título = primeiros 60 caracteres da pergunta.
- Enquanto a conversa responde (`status: 'responding'`), novo envio, retry ou exclusão nela →
  `409 CONFLICT` ("Aguarde a resposta anterior terminar.").
- `conversation`: `{ id, title, lastMessageAt, messageCount, status, createdAt }`; ordem: atividade
  mais recente primeiro.
- `message`: `{ id, conversationId, role, content, status, products, error, createdAt, updatedAt }`;
  `role` ∈ `user`, `assistant`; `status` ∈ `pending`, `streaming`, `completed`, `failed`;
  `products` são os cards dos produtos citados (`{ id, name, priceCents, category, image }`);
  `error` traz a mensagem amigável quando a resposta falha.
- Mensagens vêm em ordem cronológica (mais antiga primeiro). Para carregar as anteriores, repita a
  chamada com `before = meta.nextCursor` até `hasMore` ser `false`.

## Tarefas em segundo plano

Sempre do usuário da sessão (`tasks:own`); id de outro usuário → `404`.

| Método | Rota             | Query                                | Resposta        |
| ------ | ---------------- | ------------------------------------ | --------------- |
| GET    | `/api/tasks`     | `status`, `type`, `page`, `pageSize` | lista de `task` |
| GET    | `/api/tasks/:id` | —                                    | `task`          |

### Disparos

| Método | Rota                        | Permissão              | Body                                  | Resposta                 |
| ------ | --------------------------- | ---------------------- | ------------------------------------- | ------------------------ |
| POST   | `/api/reports/products-pdf` | `reports:products_pdf` | `{ category?, status?, q? }`          | `202 { data: { task } }` |
| POST   | `/api/ai/catalog-summary`   | `ai:catalog_summary`   | `{ category? }`                       | `202 { data: { task } }` |
| POST   | `/api/products/import`      | `products:import`      | ver [Importação CSV](#importacao-csv) | `202 { data: { task } }` |

Os três são só de `owner`/`admin` (`member` → `403`); campos extras → `400`.

- `task`: `{ id, type, status, progress, result, error, createdAt, finishedAt }`; `type` ∈
  `report.products_pdf`, `import.products_csv`, `ai.catalog_summary`; `status` ∈ `queued`,
  `running`, `completed`, `failed`; `progress` de 0 a 100.
- `result` da tarefa concluída: `report.products_pdf` → `{ mediaFileId }` (PDF privado; baixe com
  `GET /api/media/:id/signed-url?disposition=attachment`); `ai.catalog_summary` → `{ summary }`
  (Markdown); `import.products_csv` → `{ stats: { total, created, updated, failed, errors } }`.
- O mesmo disparo (mesmo usuário, tipo e corpo) repetido dentro de 1 minuto devolve a mesma tarefa.
- PDF: capa, sumário por categoria, tabela ordenada por categoria e nome, rodapé "Página X de Y",
  marca d'água "Confidencial — {empresa}", metadados e anexo `produtos.csv` (separador `;`). Usa os
  mesmos filtros da listagem de produtos (`q`, `category`, `status`).
- Resumo por IA: até ~300 palavras sobre os produtos ativos (opcionalmente de uma categoria);
  catálogo sem produtos ativos → tarefa `failed` com mensagem amigável.
- Ao concluir ou falhar, o usuário recebe uma notificação com link para `/tarefas/:id`; status e
  progresso chegam em tempo real por `task:updated`.

## Monitor de filas

`/admin/queues` (Bull Board) é restrito ao superadmin (`platform:queues`). Sem sessão ou sem
permissão, a navegação é levada para `/entrar` e chamadas JSON recebem `401`/`403`. Ações do monitor
(reprocessar, remover, pausar) só são aceitas com `Origin`/`Referer` da própria aplicação.

## Emails

Enviados sempre pelo worker (fila `email`, até 5 tentativas com backoff exponencial de 30 s); a api
só enfileira. Templates: boas-vindas (registro), convite, redefinição de senha, senha alterada e
convite aceito (aviso para quem convidou). Em desenvolvimento os emails ficam no Mailpit:
<http://localhost:8025>.

## Superadmin

Criado por script (não há rota pública):

```bash
docker compose exec api npm run create-superadmin -- --email ops@exemplo.com --name "Operação"
# produção: docker exec -it <container api> node dist/scripts/create-superadmin.js --email ... --name ...
```

A senha é lida sem eco (ou de `--password-stdin`). Se o email já for de um superadmin, o script
oferece redefinir a senha (e revoga as sessões dele).

## Plataforma

Rotas do superadmin (`platform:tenants`). O superadmin vê só metadados e contagens das empresas,
nunca dados de domínio (produtos, conversas, arquivos).

| Método | Rota                               | Corpo / query                         | Resposta               |
| ------ | ---------------------------------- | ------------------------------------- | ---------------------- |
| GET    | `/api/platform/tenants`            | `q`, `status`, `sort`, paginação      | lista de empresas      |
| PATCH  | `/api/platform/tenants/:id/status` | `{ status: 'active' \| 'suspended' }` | empresa atualizada     |
| GET    | `/api/platform/stats`              | —                                     | totais e jobs por fila |

- Listagem: `q` busca no nome e no identificador (slug); `status` = `active` ou `suspended`;
  `sort` aceita `name` e `createdAt` (padrão `-createdAt`). Cada item:
  `{ id, name, slug, status, suspendedAt, createdAt, usersCount, productsCount }`.
- Suspender incrementa o `tokenVersion` de todos os usuários da empresa e revoga os refresh tokens
  na mesma transação; em seguida os caches de sessão são invalidados e um `session:revoked`
  (`reason: 'tenant_suspended'`) é publicado para a sala `tenant:{id}`, o que desconecta os sockets
  da empresa na hora. Enquanto suspensa, login e refresh respondem `403 TENANT_SUSPENDED`.
- Reativar libera novos logins; quem estava conectado precisa entrar de novo.
- Stats: `{ tenants: { total, active, suspended }, users, products, queues }`, com
  `queues[fila] = { waiting, active, delayed, completed, failed }` para `ai`, `email`, `reports`,
  `imports` e `maintenance`.
- Empresa inexistente → `404`; usuário sem `platform:tenants` → `403`.

## Dados de demonstração

```bash
docker compose exec api npm run seed -- --reset
```

Gera 3 empresas ativas (Aurora Eletrônicos, Café Serra Verde e Moda Litoral) e uma suspensa (Ponto
Certo Ferramentas), cada uma com owner, admin e membros (um desativado), convites pendentes e
expirado, 15–25 produtos, conversas com o agente, tarefas concluídas e com falha e notificações.
Os dados são reprodutíveis (`faker` com seed fixa). Flags: `--reset` (apaga os dados de domínio
antes; superadmins são mantidos), `--tenants=N` (empresas ativas, 1–20) e `--products=N`
(produtos por empresa, 1–200). Sem `--reset`, o seed recusa rodar se os dados já existirem. Em
produção exige `--force` e a palavra `CONFIRMAR` digitada.

Senha de todos os usuários: `Demo@12345`. Emails previsíveis — `owner@aurora.demo`,
`admin@aurora.demo`, `member1@aurora.demo` (até `member3`, desativado), e o mesmo padrão em
`serraverde.demo`, `litoral.demo` e `pontocerto.demo`. Fora de produção o seed cria também o
superadmin `superadmin@mini-saas.demo`. A tabela completa de credenciais é impressa ao final.
