#!/bin/sh
# docker/api/entrypoint-api.sh (§26.3) — wait-for-deps → migrate (lock) → createIndexes → server
set -eu
node dist/scripts/wait-for-deps.js
node dist/scripts/migrate.js          # migrate-mongo com lock: só uma réplica migra por vez
node dist/scripts/create-indexes.js   # createIndexes() dos models (nunca remove índices)
exec node dist/server.js
