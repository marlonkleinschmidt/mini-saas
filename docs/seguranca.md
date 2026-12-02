# Segurança

Resumo das proteções da aplicação. Detalhes normativos nas seções 10 e 11 do `PRD.md`.

## Sessão

| Cookie (prod)            | Conteúdo                                                                    | httpOnly | Secure | SameSite | Path        | Expiração        |
| ------------------------ | --------------------------------------------------------------------------- | -------- | ------ | -------- | ----------- | ---------------- |
| `__Host-access_token`    | JWT HS256 `{ sub, tid, role, prole?, ver, sid }` (`sid` = `familyId`, D-20) | ✔        | ✔      | Lax      | `/`         | 15 min           |
| `__Secure-refresh_token` | token opaco aleatório (32 bytes base64url)                                  | ✔        | ✔      | Lax      | `/api/auth` | 30 dias          |
| `__Host-csrf_token`      | token CSRF assinado (legível pelo JS)                                       | ✘        | ✔      | Lax      | `/`         | igual ao refresh |

- Em desenvolvimento (http) os nomes ficam sem prefixo e sem `Secure` (os prefixos `__Host-`/`__Secure-` exigem HTTPS). Nomes centralizados em `core/config` → `cookieNames`.
- `ver` = `user.tokenVersion`; incrementar invalida todos os access tokens (troca/reset de senha, desativação, suspensão do tenant).

- **Refresh com rotação**: cada `POST /api/auth/refresh` troca o refresh token por um novo da mesma
  família (transação). Reapresentar um token já revogado é tratado como **reuso**: a família inteira
  é revogada e o `tokenVersion` do usuário é incrementado.
- **Senhas**: argon2id (`memoryCost` 19456, `timeCost` 2); política de 8 a 128 caracteres com ao
  menos uma letra e um número; login em tempo constante (hash fictício para email inexistente).
- **Tokens de uso único** (reset de senha e convite): 32 bytes aleatórios por email, só o `sha256`
  é salvo; consumo atômico; reset revoga as sessões do usuário.
- O `authenticate` revalida a cada requisição o status do usuário, o `tokenVersion` e o status da
  empresa (cache de 60 s no redis_cache, Mongo como fonte de verdade). Desativação, troca de senha,
  "sair de todos os dispositivos" e suspensão da empresa invalidam as sessões.

## CSRF

Double-submit assinado: o cookie `csrf_token` (legível pelo JS) contém `random.HMAC(random +
sessão)`, e toda mutação (`POST`, `PUT`, `PATCH`, `DELETE`) precisa do header `X-CSRF-Token` igual
ao cookie e com assinatura válida para a sessão atual. Antes do login vale a sessão `anon`. Exceções:
`/api/health*` e o Bull Board (`/admin/queues`), protegido por cookie `SameSite=Lax`, permissão de
superadmin e conferência de `Origin`/`Referer`.

## Middlewares (ordem normativa em `core/app.ts`)

1. `app.set('trust proxy', config.TRUST_PROXY)`; `app.disable('x-powered-by')`.
2. `requestContext` (requestId + ALS) e `pino-http`.
3. Rotas de health (`/api/health`, `/api/health/ready`) — **antes** do host check, CSRF e rate limit.
4. `hostCheck`: rejeita com 400 quando `req.hostname` ∉ `ALLOWED_HOSTS` (entrada `.dominio` casa o domínio e os subdomínios).
5. `helmet` (CSP: `default-src 'self'`; `connect-src 'self' wss:`; `img-src 'self' data: https:`; `frame-ancestors 'none'`).
6. `cors` com as origens de `CORS_ORIGINS` (suporte a `https://*.dominio`) e `credentials: true`.
7. `express.json({ limit: '100kb' })`, `cookieParser()`.
8. `csrf`.
9. Rotas dos módulos (`authenticate` + `authorize` por rota; rate limits específicos).
10. `/admin/queues` (Bull Board) com `authenticate` + `authorize('platform:queues')`.
11. `notFound` + `errorHandler`.

## Permissões (RBAC)

As chaves de permissão ficam em `packages/shared/src/constants/permissions.ts` (para o frontend esconder/mostrar ações) e o mapeamento papel → permissões fica no `permissions.ts` de cada módulo do backend. Middleware: `authorize('products:create')`. Regras de **instância** (ex.: "só o dono da conversa") ficam no service.

| Permissão                                                 |      owner       |        admin        |   member   | superadmin* |
| --------------------------------------------------------- | :--------------: | :-----------------: | :--------: | :---------: |
| `products:read`                                           |        ✔         |          ✔          |     ✔      |      —      |
| `products:create` / `products:update` / `products:delete` |        ✔         |          ✔          |     ✘      |      —      |
| `products:import`                                         |        ✔         |          ✔          |     ✘      |      —      |
| `reports:products_pdf`                                    |        ✔         |          ✔          |     ✘      |      —      |
| `ai:catalog_summary`                                      |        ✔         |          ✔          |     ✘      |      —      |
| `chat:use` (próprias conversas)                           |        ✔         |          ✔          |     ✔      |      —      |
| `media:upload` (imagem de produto)                        |        ✔         |          ✔          |     ✘      |      —      |
| `media:read` (visibility `tenant`)                        |        ✔         |          ✔          |     ✔      |      —      |
| `media:read` (visibility `private`)                       |        ✔         |          ✔          | só se dono |      —      |
| `users:read`                                              |        ✔         |          ✔          |     ✘      |      —      |
| `users:update_role`                                       |        ✔         |          ✘          |     ✘      |      —      |
| `users:disable`                                           |        ✔         | ✔ (apenas `member`) |     ✘      |      —      |
| `invitations:manage`                                      | ✔ (admin/member) |  ✔ (apenas member)  |     ✘      |      —      |
| `tenant:read`                                             |        ✔         |          ✔          |     ✔      |      —      |
| `tenant:update`                                           |        ✔         |          ✘          |     ✘      |      —      |
| `notifications:own` / `tasks:own`                         |        ✔         |          ✔          |     ✔      |      ✔      |
| `platform:tenants`                                        |        —         |          —          |     —      |      ✔      |
| `platform:queues` (Bull Board)                            |        —         |          —          |     —      |      ✔      |

\* O superadmin não acessa dados de domínio dos tenants (sem impersonação na v1).

Regras adicionais:

- Ninguém altera o próprio papel nem se desativa.
- Owner não pode ser rebaixado/desativado se for o último owner ativo (RF-10).
- Admin não convida nem gerencia admins/owners.
- Conversas e mensagens: acesso exclusivo do próprio usuário (nem o owner lê conversas de outros na v1).

## Rate limiting

| Rota                                                                 | Janela | Limite                       | Chave                  |
| -------------------------------------------------------------------- | ------ | ---------------------------- | ---------------------- |
| `POST /api/auth/login`                                               | 15 min | 10                           | IP + email normalizado |
| `POST /api/auth/register`                                            | 1 h    | 5                            | IP                     |
| `POST /api/auth/forgot-password`                                     | 1 h    | 5                            | IP + email             |
| `POST /api/auth/reset-password`, `POST /api/auth/invitations/accept` | 15 min | 10                           | IP                     |
| `POST /api/auth/refresh`                                             | 1 min  | 30                           | IP                     |
| `POST /api/chat`                                                     | 1 min  | `CHAT_RATE_LIMIT_PER_MINUTE` | userId                 |
| Uploads e disparo de tarefas                                         | 1 min  | 10                           | userId                 |
| Demais rotas autenticadas                                            | 1 min  | 300                          | userId                 |

Respostas 429 com mensagem em pt-BR e header `Retry-After`.

## Arquivos

- Upload com Multer em `MEDIA_ROOT/tmp`, tipo real conferido por magic bytes (`file-type`): imagens
  JPEG, PNG e WebP; CSV conferido por extensão, MIME declarado e conteúdo UTF-8 sem bytes nulos.
  SVG e HTML são sempre recusados.
- Os arquivos nunca são servidos estaticamente. `GET /api/media/:id/signed-url` gera uma URL com
  expiração e HMAC (id, empresa, usuário, validade e disposição) e `GET /api/media/:id/content`
  exige essa assinatura **e** a sessão do mesmo usuário.

## Outras proteções

- Operator injection: entradas validadas por Zod com tipos estritos e `sanitizeFilter` ligado no
  Mongoose.
- Ids validados antes do service; id inexistente ou de outra empresa → `404`.
- Respostas e logs nunca contêm `passwordHash`, `tokenVersion`, hashes de token, cookies ou o
  header `Authorization` (`select: false`, `toJSON` e `redact` do pino). O log de acesso mascara o
  token do convite no path e a assinatura `sig` das URLs de media; o Bull Board mascara o token
  dos links nos jobs de email (o superadmin não consegue usar o link de redefinição de ninguém).
- Mensagens de autenticação genéricas ("Email ou senha inválidos"); recuperação de senha responde
  sempre igual.
- Host check (`ALLOWED_HOSTS`), CORS restrito (`CORS_ORIGINS`), helmet com CSP e Socket.IO com as
  mesmas regras de `Host`/`Origin` no handshake.
- Config: `backend/src/core/config.ts` é o único leitor de `process.env` (regra de lint); segredos
  de produção por Docker Secrets (`<VAR>_FILE`).

## Proxy e IP real

- Cadeia em produção: **Cliente → Cloudflare → Traefik → api**. O Traefik confia em `X-Forwarded-*` apenas das faixas de IP do Cloudflare (`forwardedHeaders.trustedIPs`) e repassa `X-Forwarded-For: <cliente>, <borda Cloudflare>`; a conexão TCP que chega à api vem do Traefik.
- `TRUST_PROXY=2` (confia no Traefik e na borda do Cloudflare) → `req.ip` = IP do cliente; `req.secure = true` via `X-Forwarded-Proto: https`; cookies `Secure` e rate limit por IP funcionam.
- A aplicação **não redireciona** http→https (responsabilidade exclusiva do Traefik; evita loop e mantém o healthcheck interno em HTTP).
- Se o proxy do Cloudflare for desligado (registro "DNS only"), usar `TRUST_PROXY=1`.
