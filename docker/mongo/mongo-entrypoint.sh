#!/bin/bash
# docker/mongo/mongo-entrypoint.sh — prepara o keyFile e sobe o mongod como replica set (§26.6).
# O keyFile chega como secret (dono/permissões do host) e precisa ser 400 do usuário mongodb.
set -euo pipefail
install -m 400 -o mongodb -g mongodb /run/secrets/MONGO_KEYFILE /data/configdb/keyfile
exec docker-entrypoint.sh mongod \
  --replSet "${MONGO_REPLICA_SET:-rs0}" \
  --keyFile /data/configdb/keyfile \
  --bind_ip_all \
  --wiredTigerCacheSizeGB 0.75
