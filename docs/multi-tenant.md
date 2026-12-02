# Multi-tenant

Cada empresa é um **tenant**. Todas as empresas compartilham o mesmo banco e as mesmas coleções; o
isolamento é feito pelo campo `tenantId`, aplicado no ODM (Mongoose), e não pela boa vontade de cada
query.

## Modelo

- Toda coleção de domínio (`products`, `media_files`, `invitations`, `conversations`,
  `chat_messages`, `notifications`, `background_tasks`) tem `tenantId` obrigatório e imutável,
  sempre como primeiro campo dos índices compostos de consulta. As exceções são os índices dos
  jobs de manutenção, que varrem todas as empresas (`{ status, updatedAt }` em `chat_messages` e
  `media_files`, `{ status, finishedAt }` em `background_tasks`, `{ status, expiresAt }` em
  `invitations`).
- Coleções de plataforma, sem tenant obrigatório: `tenants`, `refresh_tokens`,
  `password_reset_tokens`, `checkpoints`/`checkpoint_writes` (LangGraph) e
  `changelog`/`changelog_lock` (migrate-mongo).
- `users` tem `tenantId` (nulo só para o superadmin) e usa o plugin; login, refresh e reset de
  senha buscam por email como query de plataforma. O email é único em toda a plataforma.

## De onde vem o tenant

O `tenantId` vem **somente** do access token verificado. O middleware `authenticate` grava
`tenantId`, `userId`, `role` e `platformRole` num `AsyncLocalStorage`
(`backend/src/base/context/tenant-context.ts`) e todo o resto do código lê dali.

- Nenhum body, query, params ou header carrega `tenantId`. Os schemas Zod de entrada usam
  `.strict()`: um `tenantId` enviado pelo cliente vira `400 VALIDATION_ERROR`.
- Jobs carregam `tenantId` no payload (gravado pela api a partir do contexto) e o `createProcessor`
  restaura o contexto antes de executar. Job de tenant sem `tenantId` falha sem nova tentativa.

## Plugin de tenant

`backend/src/base/mongoose/tenant-plugin.ts`, aplicado por `createTenantSchema()`:

| Operação                                                                 | Comportamento                                                     |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `find`, `findOne`, `countDocuments`, `update*`, `delete*`, `distinct`... | acrescenta `{ tenantId }` ao filtro; `tenantId` divergente → erro |
| `aggregate`                                                              | insere `{ $match: { tenantId } }` no início do pipeline           |
| `save`, `create`, `insertMany`                                           | preenche o `tenantId` do contexto; divergente → erro              |
| update que toca `tenantId`                                               | proibido (campo imutável)                                         |
| `estimatedDocumentCount`, `bulkWrite`                                    | só em modo plataforma (importação usa `tenantBulkUpsert`)         |
| sem tenant no contexto                                                   | `TenantContextError` (500), exceto em modo plataforma             |

`$lookup` entre coleções de domínio usa `tenantLookup()`, que filtra o tenant também no
sub-pipeline.

### Modo plataforma

Ignorar o filtro de tenant exige um pedido explícito — `runAsPlatform(() => query.exec())` ou
`query.setOptions({ platform: true })` — e um comentário justificando. É permitido apenas em:

- login, refresh e reset de senha (busca por email);
- scripts (`seed`, `create-superadmin`, migrations);
- jobs de manutenção (`tokens.cleanup`, `media.orphans-cleanup`, `tasks.prune`,
  `chat.stuck-recovery`);
- rotas `/api/platform/*`, protegidas por `authorize('platform:tenants')`.

!!! warning "Execute a query dentro do callback"
`runAsPlatform(() => Model.find())` devolve a query sem executá-la; o `await` de fora roda fora
do contexto de plataforma. Use `.exec()` dentro do callback.

## Regras de acesso

- Id inexistente **ou de outra empresa** → `404`, nunca `403` (não revela que o registro existe).
- O superadmin não acessa dados de domínio das empresas: só metadados e contagens em
  `/api/platform/*` (sem impersonação na v1).
- Empresa suspensa: login e refresh → `403 TENANT_SUSPENDED`, sessões abertas invalidadas e
  sockets da empresa desconectados (ver [API → Plataforma](api.md#plataforma)).

## Outros pontos de isolamento

- **Socket.IO**: o servidor coloca cada conexão nas salas `user:{userId}` e `tenant:{tenantId}` no
  handshake; o cliente não escolhe salas.
- **Cache**: chaves do redis_cache prefixadas por `t:{tenantId}:` ou `u:{userId}:`.
- **Agente de IA**: as tools nunca recebem `tenantId` do modelo; consultam o catálogo sob o contexto
  do job e conferem `runtime.context.tenantId`. A thread do LangGraph é
  `{tenantId}:{conversationId}`.
- **Arquivos**: `MEDIA_ROOT/{tenantId}/{aaaa}/{mm}/{uuid}.{ext}`, entregues só por URL assinada
  (ver [Segurança](seguranca.md)).
