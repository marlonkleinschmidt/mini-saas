# Operação

Rotina de operação do ambiente: logs, monitor de filas, plataforma, dados de demonstração,
secrets e solução de problemas. Os comandos de produção assumem o stack `mini-saas` no Swarm (ver
[Deploy](deploy.md)).

## Comandos do dia a dia

| Ação                                        | Comando                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Novo deploy (código)                        | `cd /opt/mini-saas && ./scripts/deploy.sh`                                                      |
| Redeploy só de configuração (`.env`, stack) | `./scripts/deploy.sh --skip-build`                                                              |
| Rollback manual                             | `docker service rollback mini-saas_api` (idem `_web`, `_worker`)                                |
| Escalar a api                               | `docker service scale mini-saas_api=3`                                                          |
| Logs                                        | `docker service logs -f --since 10m mini-saas_api`                                              |
| Rotacionar secret                           | criar `NOME_V2`, ajustar `name:` no stack, `./scripts/deploy.sh --skip-build`, remover o antigo |
| Atualizar faixas do Cloudflare              | conferir https://www.cloudflare.com/ips/ e atualizar `trustedIPs` no stack                      |
| Limpeza de imagens                          | `docker image prune -af --filter 'until=168h'` (cron semanal)                                   |

Em desenvolvimento:

```bash
npm run dev                                      # sobe a stack (docker compose up --build)
docker compose logs -f api worker                # logs
docker compose restart api worker scheduler      # aplica mudanças do backend sem polling
docker compose exec api npm run migrate:status   # migrations aplicadas
docker compose exec api npm run seed -- --reset  # ambiente de demonstração
```

## Logs

- pino estruturado: JSON em stdout em produção (coletado pelo Docker) e `pino-pretty` em
  desenvolvimento.
- Cada linha traz `requestId`, `tenantId` e `userId` do contexto (também nos jobs do worker). O
  `requestId` volta para o cliente no corpo dos erros: use-o para achar a requisição no log.
- Nunca aparecem senhas, tokens, cookies, `Authorization` ou chaves de API (`redact`); a URL do
  log de acesso sai com o token do convite (`/api/auth/invitations/[redacted]`) e a assinatura de
  media (`sig=[redacted]`) mascarados; conteúdo
  de mensagens do chat não é logado em nível `info` (só tamanho e ids).
- Healthchecks (`/api/health*`) não geram log de acesso.

## Monitor de filas (Bull Board)

`/admin/queues`, só para superadmin. Mostra as filas `ai`, `email`, `reports`, `imports` e
`maintenance` com jobs aguardando, em execução, agendados, concluídos e com falha; permite
reprocessar ou remover jobs. Nos jobs de email, o token dos links de convite e de redefinição de
senha aparece como `token=[redacted]`. Também abre pelo botão "Abrir monitor de filas" em `/plataforma`.

## Plataforma (`/plataforma`)

Tela do superadmin com totais (empresas ativas/suspensas, usuários, produtos), jobs por fila e a
lista de empresas com busca, filtro por status e ordenação. **Suspender** uma empresa bloqueia o
login da equipe, encerra todas as sessões abertas e desconecta os sockets na hora; **reativar**
libera novos logins.

Criar um superadmin:

```bash
docker compose exec api npm run create-superadmin -- --email ops@exemplo.com --name "Operação"
# produção (senha pedida sem eco):
docker exec -it $(docker ps -q -f name=mini-saas_api | head -1)   node dist/scripts/create-superadmin.js --email ops@exemplo.com --name "Operação"
```

## Dados de demonstração

`npm run seed` (no container da api) gera empresas, equipe, produtos, conversas, tarefas e
notificações com a senha `Demo@12345`; detalhes e flags em
[API → Dados de demonstração](api.md#dados-de-demonstracao). Em produção o seed só roda com
`--force` e confirmação digitada — não use em um banco com clientes reais.

## Secrets

| Secret (Swarm)             | Consumido por                       | Variável                                                                            |
| -------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| `CLOUDFLARE_DNS_API_TOKEN` | traefik                             | `CF_DNS_API_TOKEN_FILE=/run/secrets/CLOUDFLARE_DNS_API_TOKEN`                       |
| `MONGO_ROOT_PASSWORD`      | mongodb                             | `MONGO_INITDB_ROOT_PASSWORD_FILE`                                                   |
| `MONGO_KEYFILE`            | mongodb                             | montado em `/run/secrets/MONGO_KEYFILE` (copiado com permissão 400 pelo entrypoint) |
| `MONGO_APP_PASSWORD`       | mongodb, api, worker, scheduler     | `MONGO_APP_PASSWORD_FILE`                                                           |
| `REDIS_QUEUE_PASSWORD`     | redis_queue, api, worker, scheduler | `REDIS_QUEUE_PASSWORD_FILE`                                                         |
| `REDIS_CACHE_PASSWORD`     | redis_cache, api, worker            | `REDIS_CACHE_PASSWORD_FILE`                                                         |
| `JWT_ACCESS_SECRET`        | api                                 | `JWT_ACCESS_SECRET_FILE`                                                            |
| `JWT_REFRESH_SECRET`       | api                                 | `JWT_REFRESH_SECRET_FILE`                                                           |
| `CSRF_SECRET`              | api                                 | `CSRF_SECRET_FILE`                                                                  |
| `MEDIA_SIGNING_SECRET`     | api, worker                         | `MEDIA_SIGNING_SECRET_FILE`                                                         |
| `OPENAI_API_KEY`           | worker                              | `OPENAI_API_KEY_FILE`                                                               |
| `SMTP_PASSWORD`            | worker                              | `SMTP_PASSWORD_FILE`                                                                |

- Secrets são imutáveis no Swarm. Rotação: criar `NOME_V2`, apontar o stack para o novo nome (`name:` no bloco `secrets`) e fazer redeploy.
- O schema de config é o mesmo para api, worker e scheduler; chaves não usadas por um serviço são **opcionais** e exigidas sob demanda pelo helper `requireConfig('OPENAI_API_KEY')` no módulo que as usa (ex.: factory do LLM no worker). Assim a api não precisa montar o secret da OpenAI.
- Em desenvolvimento, `npm run dev:setup` gera `./secrets/*` (gitignored) e o `docker-compose.yml` usa `secrets: file:` com os mesmos nomes, mantendo o mesmo código em dev e prod.

Para rotacionar um segredo de assinatura (`JWT_ACCESS_SECRET`, `CSRF_SECRET`,
`MEDIA_SIGNING_SECRET`): crie o novo secret, aponte o stack e faça o redeploy. Efeitos: trocar o
`JWT_ACCESS_SECRET` derruba os access tokens (o frontend renova pelo refresh na próxima chamada); o
`CSRF_SECRET` invalida o token CSRF atual (a página obtém outro); o `MEDIA_SIGNING_SECRET` invalida
as URLs assinadas já emitidas (validade de até 20 min). Senhas de banco e Redis exigem trocar
também a credencial no próprio serviço antes do redeploy.

## Solução de problemas

| Sintoma                                         | Causa provável                                           | O que fazer                                                                                            |
| ----------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/api/health/ready` responde 503                | Mongo ou um dos Redis fora do ar                         | ver `mongo`/`redisQueue`/`redisCache` na resposta e os logs do serviço                                 |
| api reinicia em loop na subida                  | dependência ainda não pronta ou migration travada        | logs de `wait-for-deps`/`migrate`; o lock do migrate-mongo expira em 5 min                             |
| `400 INVALID_HOST`                              | host fora de `ALLOWED_HOSTS`                             | ajustar `ALLOWED_HOSTS` no `.env` e redeploy                                                           |
| `403 CSRF_INVALID` em toda mutação              | cookie CSRF de outra sessão ou `CSRF_SECRET` trocado     | recarregar a página; conferir domínio/cookies                                                          |
| `403 TENANT_SUSPENDED`                          | empresa suspensa pela plataforma                         | reativar em `/plataforma`                                                                              |
| Notificações não chegam em tempo real           | socket desconectado ou redis_cache fora do ar            | console do navegador; `docker compose logs api` (bridge `app:events`)                                  |
| Tarefa parada em "Na fila"                      | worker parado ou fila pausada                            | logs do worker; Bull Board (fila pausada/jobs com falha)                                               |
| Resposta do chat presa em "Pensando..."         | worker caiu durante a resposta                           | o job `chat-stuck-recovery` marca a mensagem como falha em até 5 min; o usuário usa "Tentar novamente" |
| Chat responde "Não consegui responder agora"    | `OPENAI_API_KEY` ausente/inválida ou modelo indisponível | conferir o secret e `OPENAI_MODEL` no worker                                                           |
| Mudança no backend não aparece em dev (Windows) | `tsx watch` sem polling fora do WSL2                     | `docker compose restart api worker scheduler`                                                          |
| Mudança em `packages/shared` não aparece no web | o container `web` não monta o shared                     | `docker compose up -d --build web`                                                                     |
