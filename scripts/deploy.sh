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
