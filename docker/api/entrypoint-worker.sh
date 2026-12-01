#!/bin/sh
# docker/api/entrypoint-worker.sh (§26.3) — uso: entrypoint-worker.sh worker|scheduler
set -eu
ROLE="${1:?informe worker ou scheduler}"
node dist/scripts/wait-for-deps.js
exec node "dist/${ROLE}.js"
