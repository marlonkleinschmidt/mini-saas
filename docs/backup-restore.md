# Backup e restore

!!! note "Cópia viva da §28 do PRD"
Esta página acompanha o `PRD.md`. Os arquivos de produção (`docker-stack.yml`, `scripts/deploy.sh`,
`scripts/backup.sh`, `scripts/restore.sh`, `docker/web/nginx.conf`) entram na Sprint 12, que
valida o guia numa VPS nova e corrige aqui qualquer divergência.

## `scripts/backup.sh`

```bash
#!/usr/bin/env bash
# Backup do MongoDB (mongodump --archive --gzip) e da media, com rotação por tempo.
set -Eeuo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "${ROOT_DIR}/scripts/lib/load-env.sh"
load_env "${ROOT_DIR}/.env"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="${BACKUP_DIR:?}/${STAMP}"
mkdir -p "${DEST}"
chmod 700 "${BACKUP_DIR}"

MONGO_CID="$(docker ps -q -f name=mini-saas_mongodb | head -n1)"
[[ -n "${MONGO_CID}" ]] || { echo 'Container do MongoDB não encontrado' >&2; exit 1; }

echo "[backup] mongodump -> ${DEST}/mongo.archive.gz"
docker exec "${MONGO_CID}" bash -c \
  'mongodump --quiet --archive --gzip --oplog \
     --uri "mongodb://127.0.0.1:27017/?directConnection=true" \
     -u "$MONGO_INITDB_ROOT_USERNAME" -p "$(cat "$MONGO_INITDB_ROOT_PASSWORD_FILE")" \
     --authenticationDatabase admin' > "${DEST}/mongo.archive.gz"

echo "[backup] media -> ${DEST}/media.tar.gz"
docker run --rm -v mini-saas_media:/data/media:ro -v "${DEST}:/backup" alpine \
  tar -czf /backup/media.tar.gz -C /data media

sha256sum "${DEST}"/* > "${DEST}/SHA256SUMS"
echo "[backup] rotação: removendo backups com mais de ${BACKUP_RETENTION_DAYS:-14} dias"
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_RETENTION_DAYS:-14}" -exec rm -rf {} +
echo "[backup] concluído: ${DEST}"
```

Agendamento (cron do usuário `deploy`, 03:15 UTC diário) e cópia externa recomendada (rclone/S3/Backblaze):

```bash
crontab -e
15 3 * * * /opt/mini-saas/scripts/backup.sh >> /var/log/mini-saas-backup.log 2>&1
```

## `scripts/restore.sh`

```bash
#!/usr/bin/env bash
# Uso: ./scripts/restore.sh /opt/backups/mini-saas/20261201T031500Z [--with-media]
set -Eeuo pipefail
SRC="${1:?informe o diretório do backup}"
WITH_MEDIA="${2:-}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "${ROOT_DIR}/scripts/lib/load-env.sh"
load_env "${ROOT_DIR}/.env"

(cd "${SRC}" && sha256sum -c SHA256SUMS)
read -rp "Isto SOBRESCREVE o banco ${MONGO_DB}. Digite RESTAURAR para continuar: " CONFIRM
[[ "${CONFIRM}" == 'RESTAURAR' ]] || exit 1

echo '[restore] parando api, worker e scheduler'
for s in api worker scheduler; do docker service scale "mini-saas_${s}=0"; done

MONGO_CID="$(docker ps -q -f name=mini-saas_mongodb | head -n1)"
docker exec -i "${MONGO_CID}" bash -c \
  'mongorestore --archive --gzip --drop --oplogReplay \
     --uri "mongodb://127.0.0.1:27017/?directConnection=true" \
     -u "$MONGO_INITDB_ROOT_USERNAME" -p "$(cat "$MONGO_INITDB_ROOT_PASSWORD_FILE")" \
     --authenticationDatabase admin' < "${SRC}/mongo.archive.gz"

if [[ "${WITH_MEDIA}" == '--with-media' ]]; then
  echo '[restore] media'
  docker run --rm -v mini-saas_media:/data/media -v "${SRC}:/backup:ro" alpine \
    sh -c 'rm -rf /data/media/* && tar -xzf /backup/media.tar.gz -C /data && chown -R 1000:1000 /data/media'
fi

echo '[restore] religando serviços'
docker service scale mini-saas_api=2 mini-saas_worker=1 mini-saas_scheduler=1
```

Procedimento documentado em `docs/backup-restore.md`: (1) escolher o backup, (2) rodar o restore, (3) verificar `/api/health/ready`, login e contagem de produtos por tenant, (4) testar o restore mensalmente em ambiente separado.
