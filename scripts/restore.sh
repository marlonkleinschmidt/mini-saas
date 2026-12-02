#!/usr/bin/env bash
# Restore de um backup do scripts/backup.sh (§28.2).
# Uso: ./scripts/restore.sh /opt/backups/mini-saas/20261201T031500Z [--with-media]
set -Eeuo pipefail
SRC="${1:?informe o diretório do backup}"
WITH_MEDIA="${2:-}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/lib/load-env.sh
source "${ROOT_DIR}/scripts/lib/load-env.sh"
load_env "${ROOT_DIR}/.env"

(cd "${SRC}" && sha256sum -c SHA256SUMS)
read -rp "Isto SOBRESCREVE o banco ${MONGO_DB}. Digite RESTAURAR para continuar: " CONFIRM
[[ "${CONFIRM}" == 'RESTAURAR' ]] || exit 1

MONGO_CID="$(docker ps -q -f name=mini-saas_mongodb | head -n1)"
[[ -n "${MONGO_CID}" ]] || { echo 'Container do MongoDB não encontrado' >&2; exit 1; }

echo '[restore] parando api, worker e scheduler'
for s in api worker scheduler; do docker service scale "mini-saas_${s}=0"; done

echo '[restore] mongorestore'
docker exec -i "${MONGO_CID}" bash -c \
  'mongorestore --quiet --archive --gzip --drop --oplogReplay \
     --uri "mongodb://127.0.0.1:27017/?directConnection=true" \
     -u "$MONGO_INITDB_ROOT_USERNAME" -p "$(cat "$MONGO_INITDB_ROOT_PASSWORD_FILE")" \
     --authenticationDatabase admin' < "${SRC}/mongo.archive.gz"

if [[ "${WITH_MEDIA}" == '--with-media' ]]; then
  echo '[restore] media'
  # uid/gid 1000 = usuário node da imagem da api
  docker run --rm -v mini-saas_media:/data/media -v "${SRC}:/backup:ro" alpine \
    sh -c 'rm -rf /data/media/* && tar -xzf /backup/media.tar.gz -C /data && chown -R 1000:1000 /data/media'
fi

echo '[restore] religando serviços'
docker service scale mini-saas_api=2 mini-saas_worker=1 mini-saas_scheduler=1
echo '[restore] concluído: confira /api/health/ready, o login e a contagem de produtos por empresa'
