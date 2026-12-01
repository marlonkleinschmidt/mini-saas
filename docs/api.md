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
| GET    | `/api/health`       | `200 { status: 'ok' }` sem I/O; `503` durante o graceful shutdown                                                                  |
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
  refresh) ou para a sessão anônima antes do login. Falha → `403 CSRF_INVALID`: chame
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
| Rotas autenticadas                  | 1 min  | 300    | usuário                                      |

Excedido → `429 RATE_LIMITED` com o header `Retry-After` (segundos).

## Empresa

| Método | Rota          | Permissão       | Body       | Resposta                                                               |
| ------ | ------------- | --------------- | ---------- | ---------------------------------------------------------------------- |
| GET    | `/api/tenant` | `tenant:read`   | —          | `200 { data: { id, name, slug, status, stats: { users, products } } }` |
| PATCH  | `/api/tenant` | `tenant:update` | `{ name }` | `200 { data: { id, name, slug, status } }` (somente owner)             |

A empresa é sempre a da sessão. `stats.products` passa a ser contado na Sprint 4 (produtos).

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
