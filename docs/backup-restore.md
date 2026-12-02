# Backup e restore

!!! note "Cópia viva da §28 do PRD"
Esta página acompanha o `PRD.md`. Em caso de divergência, valem `scripts/backup.sh` e
`scripts/restore.sh` do repositório.

## `scripts/backup.sh`

Gera `BACKUP_DIR/<UTC>/` com `mongo.archive.gz` (`mongodump --oplog`, snapshot consistente do
replica set), `media.tar.gz` (volume `mini-saas_media`) e `SHA256SUMS` (caminhos relativos: a
conferência funciona também numa cópia em outro diretório). Arquivos criados com `umask 077`; se
qualquer passo falhar, o diretório incompleto é removido. Depois remove backups com mais de
`BACKUP_RETENTION_DAYS` dias.

```bash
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
```

Preparação (uma vez) — o diretório de backup e o arquivo de log precisam pertencer ao usuário `deploy`:

```bash
sudo install -d -o deploy -g deploy -m 700 /opt/backups/mini-saas
sudo install -o deploy -g deploy -m 640 /dev/null /var/log/mini-saas-backup.log
```

Agendamento (cron do usuário `deploy`, 03:15 UTC diário) e cópia externa recomendada (rclone/S3/Backblaze):

```bash
crontab -e
15 3 * * * /opt/mini-saas/scripts/backup.sh >> /var/log/mini-saas-backup.log 2>&1
```

## `scripts/restore.sh`

```bash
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
```

## Procedimento

1. Escolher o backup (`ls /opt/backups/mini-saas`).
2. Rodar `./scripts/restore.sh <diretório> [--with-media]` e digitar `RESTAURAR`.
3. Verificar `/api/health/ready`, login e contagem de produtos por empresa (`/plataforma`).
4. Testar o restore mensalmente em ambiente separado.
