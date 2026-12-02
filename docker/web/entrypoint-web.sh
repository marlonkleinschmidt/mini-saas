#!/bin/sh
# docker/web/entrypoint-web.sh — nginx com drenagem no encerramento (§26.7).
# No SIGTERM/SIGQUIT do Swarm: /health passa a responder 503 (o Traefik tira a réplica do
# balanceamento no próximo healthCheck, a cada 10 s), o nginx segue atendendo por 12 s e só então
# encerra com SIGQUIT (graceful). Sem isso o rollout derruba requisições já roteadas para a réplica.
set -eu
DRAIN_SECONDS=12

/docker-entrypoint.sh nginx -g 'daemon off;' &
NGINX_PID=$!

drain() {
  touch /tmp/draining
  sleep "${DRAIN_SECONDS}"
  kill -QUIT "${NGINX_PID}" 2> /dev/null || true
}
trap drain TERM QUIT INT

# O primeiro `wait` é interrompido pelo sinal (o trap roda); o segundo espera o nginx terminar.
wait "${NGINX_PID}" || true
wait "${NGINX_PID}" || true
