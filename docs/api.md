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
