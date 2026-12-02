#!/usr/bin/env bash
# Backup do MongoDB (mongodump --archive --gzip --oplog) e da media, com rotação por tempo (§28.1).
# Uso: ./scripts/backup.sh   (cron diário do usuário deploy; ver docs/backup-restore.md)
set -Eeuo pipefail
umask 077   # arquivos de backup legíveis só pelo dono

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/lib/load-env.sh
source "${ROOT_DIR}/scripts/lib/load-env.sh"
load_env "${ROOT_DIR}/.env"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="${BACKUP_DIR:?defina BACKUP_DIR no .env}/${STAMP}"
mkdir -p "${DEST}"
chmod 700 "${BACKUP_DIR}"
# Backup incompleto não fica para trás (nem conta na rotação como válido).
trap 'echo "[backup] falhou; removendo ${DEST}" >&2; rm -rf "${DEST}"' ERR

MONGO_CID="$(docker ps -q -f name=mini-saas_mongodb | head -n1)"
[[ -n "${MONGO_CID}" ]] || { echo 'Container do MongoDB não encontrado' >&2; exit 1; }

echo "[backup] mongodump -> ${DEST}/mongo.archive.gz"
# A senha root vem do secret montado no container (nunca passa pelo host).
docker exec "${MONGO_CID}" bash -c \
  'mongodump --quiet --archive --gzip --oplog \
     --uri "mongodb://127.0.0.1:27017/?directConnection=true" \
     -u "$MONGO_INITDB_ROOT_USERNAME" -p "$(cat "$MONGO_INITDB_ROOT_PASSWORD_FILE")" \
     --authenticationDatabase admin' > "${DEST}/mongo.archive.gz"

echo "[backup] media -> ${DEST}/media.tar.gz"
docker run --rm -v mini-saas_media:/data/media:ro -v "${DEST}:/backup" alpine \
  tar -czf /backup/media.tar.gz -C /data media

# Caminhos relativos: a conferência funciona também numa cópia em outro diretório.
(cd "${DEST}" && sha256sum mongo.archive.gz media.tar.gz > SHA256SUMS)
trap - ERR

echo "[backup] rotação: removendo backups com mais de ${BACKUP_RETENTION_DAYS:-14} dias"
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_RETENTION_DAYS:-14}" -exec rm -rf {} +
echo "[backup] concluído: ${DEST}"
