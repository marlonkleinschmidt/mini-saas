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
