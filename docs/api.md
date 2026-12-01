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

| Método | Rota                        | Body                                     | Resposta                                                                                    |
| ------ | --------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/api/auth/csrf` 🌐         | —                                        | `200 { data: { csrfToken } }` + cookie                                                      |
| POST   | `/api/auth/register` 🌐     | `{ companyName, name, email, password }` | `201 { data: { user, tenant } }` + cookies — cria a empresa e o usuário `owner`             |
| POST   | `/api/auth/login` 🌐        | `{ email, password }`                    | `200 { data: { user, tenant } }` + cookies; credenciais erradas → `401 INVALID_CREDENTIALS` |
| POST   | `/api/auth/refresh` 🌐      | — (cookie)                               | `200 { data: { user, tenant } }` + cookies rotacionados                                     |
| POST   | `/api/auth/logout`          | —                                        | `204` (revoga a sessão atual e limpa os cookies)                                            |
| POST   | `/api/auth/logout-all`      | —                                        | `204` (revoga todas as sessões e invalida todos os access tokens)                           |
| GET    | `/api/auth/me`              | —                                        | `200 { data: { user, tenant, permissions } }`                                               |
| PATCH  | `/api/auth/me`              | `{ name }`                               | `200 { data: user }`                                                                        |
| POST   | `/api/auth/change-password` | `{ currentPassword, newPassword }`       | `204` (revoga as outras sessões; a atual recebe um novo access token)                       |

- `user`: `{ id, name, email, role, platformRole, status, lastLoginAt, createdAt }`;
  `tenant`: `{ id, name, slug, status }` (`null` para o superadmin).
- Senha: 8–128 caracteres, com ao menos uma letra e um número. Email é normalizado em minúsculas e
  é único em toda a plataforma (`409 CONFLICT` no register se já existir).
- `permissions` lista as chaves da matriz RBAC (§13 da PRD) do papel do usuário.

### Rate limits

| Rota                      | Janela | Limite | Chave                                        |
| ------------------------- | ------ | ------ | -------------------------------------------- |
| `POST /api/auth/login`    | 15 min | 10     | IP + email (só tentativas que falham contam) |
| `POST /api/auth/register` | 1 h    | 5      | IP                                           |
| `POST /api/auth/refresh`  | 1 min  | 30     | IP                                           |
| Rotas autenticadas        | 1 min  | 300    | usuário                                      |

Excedido → `429 RATE_LIMITED` com o header `Retry-After` (segundos).

## Superadmin

Criado por script (não há rota pública):

```bash
docker compose exec api npm run create-superadmin -- --email ops@exemplo.com --name "Operação"
# produção: docker exec -it <container api> node dist/scripts/create-superadmin.js --email ... --name ...
```

A senha é lida sem eco (ou de `--password-stdin`). Se o email já for de um superadmin, o script
oferece redefinir a senha (e revoga as sessões dele).
