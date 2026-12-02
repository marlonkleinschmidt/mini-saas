# Deploy em VPS Ubuntu

!!! note "Cópia viva da §27 do PRD"
Esta página acompanha o `PRD.md`. Arquivos de produção: `docker-stack.yml`, `scripts/deploy.sh`,
`scripts/lib/load-env.sh`, `scripts/backup.sh`, `scripts/restore.sh`, `docker/web/nginx.conf` e
`docker/web/security-headers.inc`. Em caso de divergência, valem os arquivos do repositório.

> Pré-requisitos: VPS Ubuntu 24.04 LTS (referência: 4 vCPU, 8 GB RAM, 80 GB SSD) com IP público fixo; domínio `mini-saas.com.br` com DNS gerenciado no Cloudflare; repositório no GitHub (`marlonkleinschmidt/mini-saas`); conta OpenAI e servidor SMTP.
> Convenções: comandos executados como o usuário `deploy` (com `sudo` quando indicado); `<IP_DA_VPS>` = IP público. Nunca colar segredos diretamente na linha de comando: use `read -rs` (não fica no histórico).

## Preparar o servidor

```bash
# como root, no primeiro acesso
apt update && apt -y full-upgrade
apt -y install ca-certificates curl gnupg git ufw fail2ban unattended-upgrades jq openssl
dpkg-reconfigure -plow unattended-upgrades

# usuário de deploy
adduser --disabled-password --gecos '' deploy
usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh && cp ~/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
echo 'deploy ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/deploy && chmod 440 /etc/sudoers.d/deploy

# SSH: somente chave, sem root
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
sed -i 's/^#\?PermitRootLogin .*/PermitRootLogin no/' /etc/ssh/sshd_config
systemctl restart ssh

# o servidor fica em UTC (a aplicação converte para America/Sao_Paulo)
timedatectl set-timezone UTC

# swap de 2 GB (proteção contra picos de memória)
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
sysctl vm.swappiness=10 && echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf

# requisito recomendado para o Redis
echo 'vm.overcommit_memory=1' > /etc/sysctl.d/99-redis.conf && sysctl --system
```

## Firewall

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

> As portas publicadas pelo Docker manipulam o iptables diretamente e podem contornar regras do UFW. Como só 80/443 são publicadas (pelo Traefik), isso é aceitável. Para restringir 80/443 às faixas do Cloudflare, usar o firewall do provedor da VPS ou a cadeia `DOCKER-USER`. As portas do Swarm (2377, 7946, 4789) não devem ser abertas em instalação de nó único.

## Instalar o Docker Engine (repositório oficial)

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker deploy
# sair e entrar novamente na sessão SSH para o grupo valer
docker version && docker compose version

# rotação de logs dos containers
sudo tee /etc/docker/daemon.json > /dev/null <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
JSON
sudo systemctl restart docker
```

## Inicializar o Swarm

```bash
docker swarm init --advertise-addr <IP_DA_VPS>
docker info --format '{{.Swarm.LocalNodeState}}'   # deve imprimir: active
docker node ls
```

## Criar as redes overlay

```bash
# pública: Traefik + api + web (acesso à internet, recebe tráfego HTTP)
docker network create --driver overlay --attachable traefik_public
# interna isolada: comunicação entre serviços de backend, sem internet
docker network create --driver overlay --internal mini-saas_internal
# saída: worker e scheduler acessam OpenAI/SMTP, sem ligação com o Traefik
docker network create --driver overlay mini-saas_egress
docker network ls --filter driver=overlay
docker network inspect mini-saas_internal --format '{{.Internal}}'   # true
```

## Cloudflare: DNS, SSL e token de API

1. **DNS** (zona `mini-saas.com.br` → DNS → Records):
   - `A` `@` → `<IP_DA_VPS>` — Proxied (nuvem laranja).
   - `CNAME` `www` → `mini-saas.com.br` — Proxied.
   - `CNAME` `*` → `mini-saas.com.br` — Proxied (preparação para subdomínios).
2. **SSL/TLS** → Overview → modo **Full (strict)** (o Traefik apresenta o certificado Let's Encrypt válido). Em Edge Certificates, ativar "Always Use HTTPS" e TLS mínimo 1.2.
3. **Token de API** (My Profile → API Tokens → Create Token → template **Edit zone DNS**):
   - Permissions: **Zone → DNS → Edit** (obrigatória para criar os registros TXT do DNS-01). Adicionar também **Zone → Zone → Read** (o cliente ACME do Traefik/lego precisa ler a zona para descobrir o Zone ID).
   - Zone Resources: **Include → Specific zone → mini-saas.com.br**.
   - (Opcional) Client IP Address Filtering: `<IP_DA_VPS>`; TTL do token conforme a política de rotação.
   - Copiar o token (exibido uma única vez).
4. **Validar o token e criar o Docker Secret** (o token nunca vai para arquivo versionado nem para o `.env`):

```bash
read -rs CF_TOKEN   # colar o token e pressionar Enter (não aparece na tela)
curl -s -H "Authorization: Bearer ${CF_TOKEN}" https://api.cloudflare.com/client/v4/user/tokens/verify | jq '.success, .result.status'
# esperado: true / "active"
printf '%s' "${CF_TOKEN}" | docker secret create CLOUDFLARE_DNS_API_TOKEN -
unset CF_TOKEN
docker secret ls
```

> O challenge DNS-01 é obrigatório para o certificado wildcard (`*.mini-saas.com.br`); HTTP-01 e TLS-ALPN-01 não cobrem wildcard. O resolver do Traefik usa **apenas** `dnsChallenge` (não habilitar `tlsChallenge`/`httpChallenge` no mesmo resolver).

## Clonar o repositório

```bash
sudo mkdir -p /opt/mini-saas && sudo chown deploy:deploy /opt/mini-saas
# chave de deploy somente leitura cadastrada no GitHub (Settings → Deploy keys)
ssh-keygen -t ed25519 -C 'deploy@mini-saas' -f ~/.ssh/github_deploy -N ''
cat ~/.ssh/github_deploy.pub   # cadastrar no repositório
cat >> ~/.ssh/config <<'CFG'
Host github.com
  IdentityFile ~/.ssh/github_deploy
  IdentitiesOnly yes
CFG
git clone git@github.com:marlonkleinschmidt/mini-saas.git /opt/mini-saas
cd /opt/mini-saas
chmod +x scripts/*.sh
```

## `.env` de produção

```bash
cd /opt/mini-saas
cp .env.example .env
chmod 600 .env
nano .env
```

Valores obrigatórios (sem aspas; segredos **não** vão aqui, vão em secrets):

```dotenv
NODE_ENV=production
PORT=3000
APP_URL=https://mini-saas.com.br
DOMAIN=mini-saas.com.br
ACME_EMAIL=ops@mini-saas.com.br
ALLOWED_HOSTS=mini-saas.com.br,.mini-saas.com.br,localhost,127.0.0.1
CORS_ORIGINS=https://mini-saas.com.br,https://*.mini-saas.com.br
TRUST_PROXY=2
LOG_LEVEL=info
MONGO_HOST=mongodb
MONGO_PORT=27017
MONGO_DB=mini_saas
MONGO_REPLICA_SET=rs0
MONGO_INITDB_ROOT_USERNAME=root
MONGO_APP_USER=mini_saas_app
REDIS_QUEUE_HOST=redis_queue
REDIS_QUEUE_PORT=6379
REDIS_CACHE_HOST=redis_cache
REDIS_CACHE_PORT=6379
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL_DAYS=30
MEDIA_ROOT=/data/media
MEDIA_MAX_UPLOAD_MB=5
IMPORT_MAX_UPLOAD_MB=10
MEDIA_SIGNED_URL_TTL_SECONDS=900
OPENAI_MODEL=gpt-5.5-mini
AI_MAX_HISTORY_MESSAGES=20
CHAT_RATE_LIMIT_PER_MINUTE=20
SMTP_HOST=smtp.seu-provedor.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=usuario-smtp
SMTP_FROM=Mini SaaS <no-reply@mini-saas.com.br>
WORKER_CONCURRENCY_AI=5
WORKER_CONCURRENCY_DEFAULT=5
WAIT_FOR_DEPS_TIMEOUT_SECONDS=180
REGISTRY=ghcr.io/marlonkleinschmidt
BACKUP_DIR=/opt/backups/mini-saas
BACKUP_RETENTION_DAYS=14
VITE_API_BASE_URL=/api
VITE_SOCKET_PATH=/socket.io
VITE_APP_NAME=Mini SaaS
```

Regras: `ALLOWED_HOSTS` contém só hostnames (sem `https://`) e **precisa** de `localhost` e `127.0.0.1` (healthcheck interno); `CORS_ORIGINS` sempre com `https://`; `TRUST_PROXY` ≥ 1 (a api recusa subir em produção com `0`). O `.env` de produção é diferente do de desenvolvimento e nunca é commitado. Remova do `.env` copiado as linhas só de desenvolvimento (`CHOKIDAR_USEPOLLING`).

## Criar os demais secrets

```bash
# senhas usadas em URIs: hex evita caracteres especiais
openssl rand -hex 32 | tr -d '\n' | docker secret create MONGO_ROOT_PASSWORD -
openssl rand -hex 32 | tr -d '\n' | docker secret create MONGO_APP_PASSWORD -
openssl rand -hex 32 | tr -d '\n' | docker secret create REDIS_QUEUE_PASSWORD -
openssl rand -hex 32 | tr -d '\n' | docker secret create REDIS_CACHE_PASSWORD -

# keyFile do replica set (6 a 1024 caracteres base64)
openssl rand -base64 756 | docker secret create MONGO_KEYFILE -

# segredos de assinatura
openssl rand -base64 64 | tr -d '\n' | docker secret create JWT_ACCESS_SECRET -
openssl rand -base64 64 | tr -d '\n' | docker secret create JWT_REFRESH_SECRET -
openssl rand -base64 64 | tr -d '\n' | docker secret create CSRF_SECRET -
openssl rand -base64 64 | tr -d '\n' | docker secret create MEDIA_SIGNING_SECRET -

# credenciais externas (digitadas sem eco)
read -rs OPENAI_KEY && printf '%s' "${OPENAI_KEY}" | docker secret create OPENAI_API_KEY - && unset OPENAI_KEY
read -rs SMTP_PASS && printf '%s' "${SMTP_PASS}" | docker secret create SMTP_PASSWORD - && unset SMTP_PASS

docker secret ls
```

> Os valores gerados não ficam salvos em disco. Para operações manuais no banco use `docker exec` no container do Mongo, onde o secret está montado (ver [Replica set do MongoDB](#replica-set-do-mongodb)). Guarde uma cópia das credenciais externas (OpenAI, SMTP, Cloudflare) no gerenciador de senhas da equipe.

## Login no GHCR

1. GitHub → Settings → Developer settings → Personal access tokens (classic) → Generate: escopos `write:packages` e `read:packages` (e `repo` se o repositório for privado). Expiração conforme a política de rotação.
2. Login na VPS (credencial salva em `~/.docker/config.json` do usuário `deploy`, usada pelo `--with-registry-auth`):

```bash
read -rs GHCR_TOKEN
printf '%s' "${GHCR_TOKEN}" | docker login ghcr.io -u marlonkleinschmidt --password-stdin
unset GHCR_TOKEN
```

Imagens: `ghcr.io/marlonkleinschmidt/mini-saas-api` e `ghcr.io/marlonkleinschmidt/mini-saas-web` (privadas por padrão no primeiro push).

## Script de deploy (`scripts/deploy.sh`)

Valida Swarm, secrets, redes (`mini-saas_internal` precisa ser `--internal`), `NODE_ENV`, `ALLOWED_HOSTS` e as variáveis usadas na interpolação; depois faz `git pull`, build e push das imagens com a tag do commit, `docker stack deploy` e força o rollout (start-first + rollback automático). Com `--skip-build` reaplica `.env`/stack usando a imagem em execução.

```bash
#!/usr/bin/env bash
# Deploy da stack no Swarm (§27.11). Uso: ./scripts/deploy.sh [--skip-build]
#   sem flag:     git pull → build das imagens (tag = sha curto) → push no GHCR → stack deploy → rollout
#   --skip-build: reaplica .env/docker-stack.yml com a imagem em execução (sem build nem pull)
set -Eeuo pipefail

STACK_NAME='mini-saas'
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
SKIP_BUILD=false
case "${1:-}" in
  '') ;;
  --skip-build) SKIP_BUILD=true ;;
  *) printf 'Uso: %s [--skip-build]\n' "$0" >&2; exit 2 ;;
esac

REQUIRED_SECRETS=(CLOUDFLARE_DNS_API_TOKEN MONGO_ROOT_PASSWORD MONGO_APP_PASSWORD MONGO_KEYFILE
  REDIS_QUEUE_PASSWORD REDIS_CACHE_PASSWORD JWT_ACCESS_SECRET JWT_REFRESH_SECRET CSRF_SECRET
  MEDIA_SIGNING_SECRET OPENAI_API_KEY SMTP_PASSWORD)
REQUIRED_NETWORKS=(traefik_public mini-saas_internal mini-saas_egress)

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mERRO: %s\033[0m\n' "$*" >&2; exit 1; }

# shellcheck source=scripts/lib/load-env.sh
source "${ROOT_DIR}/scripts/lib/load-env.sh"   # define apenas a função load_env (não lê o .env)

cd "${ROOT_DIR}"
[[ -f "${ENV_FILE}" ]] || fail '.env não encontrado na raiz do projeto.'
load_env "${ENV_FILE}"

log 'Validando pré-condições'
[[ "$(docker info --format '{{.Swarm.LocalNodeState}}')" == 'active' ]] || fail 'Swarm não está ativo (docker swarm init).'
for s in "${REQUIRED_SECRETS[@]}"; do
  docker secret inspect "${s}" > /dev/null 2>&1 || fail "Secret ausente: ${s}"
done
for n in "${REQUIRED_NETWORKS[@]}"; do
  [[ "$(docker network inspect "${n}" --format '{{.Driver}}' 2> /dev/null)" == 'overlay' ]] || fail "Rede overlay ausente: ${n}"
done
[[ "$(docker network inspect mini-saas_internal --format '{{.Internal}}')" == 'true' ]] || fail 'mini-saas_internal precisa ser --internal.'
[[ "${NODE_ENV:-}" == 'production' ]] || fail 'NODE_ENV precisa ser production.'
IFS=',' read -ra HOSTS <<< "${ALLOWED_HOSTS:-}"
printf '%s\n' "${HOSTS[@]}" | sed 's/ //g' | grep -qx 'localhost' || fail 'ALLOWED_HOSTS precisa conter localhost.'
for v in DOMAIN ACME_EMAIL REGISTRY MONGO_DB MONGO_APP_USER MONGO_INITDB_ROOT_USERNAME MONGO_REPLICA_SET; do
  [[ -n "${!v:-}" ]] || fail "Variável obrigatória ausente no .env: ${v}"
done

if [[ "${SKIP_BUILD}" == 'false' ]]; then
  log 'Atualizando código (git pull)'
  git pull --ff-only
  IMAGE_TAG="$(git rev-parse --short HEAD)"
  export IMAGE_TAG

  log "Build das imagens (tag ${IMAGE_TAG})"
  docker build -f docker/api/Dockerfile --target runtime \
    -t "${REGISTRY}/mini-saas-api:${IMAGE_TAG}" -t "${REGISTRY}/mini-saas-api:latest" .
  docker build -f docker/web/Dockerfile --target runtime \
    --build-arg VITE_API_BASE_URL="${VITE_API_BASE_URL:-/api}" \
    --build-arg VITE_SOCKET_PATH="${VITE_SOCKET_PATH:-/socket.io}" \
    --build-arg VITE_APP_NAME="${VITE_APP_NAME:-Mini SaaS}" \
    -t "${REGISTRY}/mini-saas-web:${IMAGE_TAG}" -t "${REGISTRY}/mini-saas-web:latest" .

  log 'Push para o GHCR'
  for image in mini-saas-api mini-saas-web; do
    docker push "${REGISTRY}/${image}:${IMAGE_TAG}"
    docker push "${REGISTRY}/${image}:latest"
  done
else
  log 'Modo --skip-build: reutilizando a imagem em execução'
  CURRENT="$(docker service inspect "${STACK_NAME}_api" --format '{{.Spec.TaskTemplate.ContainerSpec.Image}}' 2> /dev/null || true)"
  CURRENT="${CURRENT%%@*}"
  IMAGE_TAG="${CURRENT##*:}"
  [[ -n "${CURRENT}" && "${IMAGE_TAG}" != "${CURRENT}" ]] || IMAGE_TAG='latest'
  export IMAGE_TAG
  echo "IMAGE_TAG=${IMAGE_TAG}"
fi

log 'docker stack deploy'
docker stack deploy -c docker-stack.yml --with-registry-auth --detach=true "${STACK_NAME}"

# Mesma tag (--skip-build) não muda a spec: o --force garante o rollout. O Swarm sobe a nova réplica
# antes de derrubar a antiga (start-first) e faz rollback sozinho se o healthcheck falhar.
log 'Forçando rollout de api, web, worker e scheduler'
for svc in api web worker scheduler; do
  echo "-> ${STACK_NAME}_${svc}"
  docker service update --force --with-registry-auth --detach=false "${STACK_NAME}_${svc}" \
    || fail "Falha no rollout de ${svc} (o Swarm executa rollback automático). Veja: docker service ps ${STACK_NAME}_${svc} --no-trunc"
  # Após um rollback o comando acima ainda sai com 0, e ele volta antes do fim do `monitor` do
  # update_config: o estado final do update é quem diz se a versão nova ficou.
  for _ in $(seq 1 60); do
    state="$(docker service inspect "${STACK_NAME}_${svc}" --format '{{if .UpdateStatus}}{{.UpdateStatus.State}}{{end}}')"
    [[ "${state}" == 'updating' || "${state}" == 'rollback_started' ]] || break
    sleep 5
  done
  [[ "${state}" == 'completed' ]] \
    || fail "Rollout de ${svc} não concluído (estado: ${state:-desconhecido}); o Swarm manteve/reverteu a versão anterior. Veja: docker service ps ${STACK_NAME}_${svc} --no-trunc"
done

log 'Estado final'
docker stack services "${STACK_NAME}"
echo "Health: $(curl -fsS "https://${DOMAIN}/api/health" || echo 'indisponível')"
```

```bash
#!/usr/bin/env bash
# scripts/lib/load-env.sh — parser seguro de KEY=VALUE (§27.11). Nunca usa source/. no .env: o valor
# é exportado literalmente (& $ * @ e espaços não são interpretados), sem aspas, como no env_file.
# Este arquivo só define a função; quem chama decide qual .env carregar.
load_env() {
  local file="$1" line key value
  while IFS= read -r line || [[ -n "${line}" ]]; do
    line="${line%$'\r'}"                                  # tolera CRLF
    [[ -z "${line//[[:space:]]/}" || "${line}" =~ ^[[:space:]]*# ]] && continue
    [[ "${line}" == *=* ]] || continue
    key="${line%%=*}"
    value="${line#*=}"
    key="${key#"${key%%[![:space:]]*}"}"                  # trim à esquerda
    key="${key%"${key##*[![:space:]]}"}"                  # trim à direita
    [[ "${key}" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    export "${key}=${value}"                              # valor literal
  done < "${file}"
}
```

## Primeiro deploy

!!! warning "Não rode a stack na mesma máquina do ambiente de desenvolvimento"
O projeto do `docker-compose.yml` também se chama `mini-saas`: os volumes da stack
(`mini-saas_mongodb_data`, `mini-saas_media`...) seriam os mesmos do dev. Para testar a stack
localmente, use outro nome de stack.

```bash
cd /opt/mini-saas
./scripts/deploy.sh
```

Acompanhar a subida (a ordem é garantida por healthchecks + `wait-for-deps` + `restart_policy` com delay; é normal api/worker aguardarem o Mongo por até ~1–2 min na primeira vez):

```bash
docker stack services mini-saas            # REPLICAS devem convergir para 1/1 e 2/2
docker service ps mini-saas_api --no-trunc # estado e erros de cada task
docker service logs -f mini-saas_mongodb
docker service logs -f mini-saas_api       # wait-for-deps → migrations → índices → "API ouvindo na porta 3000"
docker service logs -f mini-saas_worker
docker service logs -f mini-saas_traefik
```

## Replica set do MongoDB

A inicialização é automática e idempotente (healthcheck, §26.6). Verificação:

```bash
MONGO_CID="$(docker ps -q -f name=mini-saas_mongodb)"
docker exec -it "${MONGO_CID}" bash -c \
  'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$(cat "$MONGO_INITDB_ROOT_PASSWORD_FILE")" --authenticationDatabase admin --eval "rs.status().members.map(m => m.name + \" \" + m.stateStr)"'
# esperado: [ 'mongodb:27017 PRIMARY' ]
```

Execução manual (somente se o healthcheck estiver falhando por outro motivo e o replica set não tiver sido iniciado):

```bash
docker exec -it "${MONGO_CID}" mongosh --quiet --nodb --file /docker/mongo/mongo-healthcheck.js; echo "exit=$?"
```

Migrations: confirmar no log da api a mensagem de migrations aplicadas (ou "nenhuma migration pendente") e, opcionalmente:

```bash
# o migrate-mongo-config.js não tem a conexão (vem da config validada): use o runner do projeto
docker exec -it "$(docker ps -q -f name=mini-saas_api | head -n1)" node dist/scripts/migrate.js status
```

## Criar o superadmin

```bash
API_CID="$(docker ps -q -f name=mini-saas_api | head -n1)"
docker exec -it "${API_CID}" node dist/scripts/create-superadmin.js --email admin@mini-saas.com.br --name 'Administrador da Plataforma'
# a senha é solicitada sem eco
```

## Verificar o certificado wildcard (DNS-01)

```bash
# 1) logs do ACME no Traefik
docker service logs mini-saas_traefik 2>&1 | grep -iE 'acme|certificate|cloudflare|error'

# 2) certificado de ORIGEM (direto no IP da VPS; o navegador vê o certificado de borda do Cloudflare)
echo | openssl s_client -connect <IP_DA_VPS>:443 -servername mini-saas.com.br 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates -ext subjectAltName
# esperado: issuer Let's Encrypt; SAN com DNS:mini-saas.com.br, DNS:*.mini-saas.com.br

# 3) um subdomínio qualquer é coberto pelo wildcard
echo | openssl s_client -connect <IP_DA_VPS>:443 -servername teste.mini-saas.com.br 2>/dev/null \
  | openssl x509 -noout -ext subjectAltName

# 4) arquivo de armazenamento do ACME
docker run --rm -v mini-saas_letsencrypt:/le alpine sh -c 'ls -l /le && cat /le/acme.json | head -c 300'
```

Problemas comuns: token sem `Zone:Read`/`DNS:Edit` ou com zona errada → erro 403 do Cloudflare no log; Cloudflare em "Flexible" → loop de redirecionamento (usar Full strict); limites do Let's Encrypt → usar temporariamente `--certificatesResolvers.letsencrypt.acme.caServer=https://acme-staging-v02.api.letsencrypt.org/directory` para testes e removê-lo depois (apagando o `acme.json` de staging).

## Smoke test pós-deploy

```bash
curl -fsS https://mini-saas.com.br/api/health          # {"status":"ok"}
curl -fsS https://mini-saas.com.br/api/health/ready    # mongo/redis "up"
curl -sI https://mini-saas.com.br/ | grep -i cache-control                  # no-cache
curl -sI http://mini-saas.com.br/ | head -n1                                # 301/308 → https
curl -s -o /dev/null -w '%{http_code}\n' -H 'Host: evil.com' https://mini-saas.com.br/api/auth/me   # 400 (host check, se passar pelo proxy) ou bloqueio na borda
```

No navegador: cadastro de empresa, login, CRUD de produto com imagem, chat respondendo em streaming, disparo do PDF e notificação em tempo real, `/admin/queues` com o superadmin (e 403/redirect com usuário comum).

## Operação contínua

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
