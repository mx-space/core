#!/bin/bash

set -euo pipefail

# Keep this entrypoint tiny:
# - `apps/core/src/app.config.ts` already supports argv + env fallback.
# - Here we only provide backward-compatible env aliases, a masked config summary,
#   and then exec the real command.

log_kv() {
  # log_kv "Key" "Value" ["Source"]
  local k="$1"
  local v="${2:-}"
  local src="${3:-}"
  if [ -n "$src" ]; then
    echo "- ${k}: ${v} (${src})"
  else
    echo "- ${k}: ${v}"
  fi
}

env_source() {
  # env_source VAR_NAME DEFAULT_VALUE
  local name="$1"
  local def="${2:-}"
  if [ -n "${!name:-}" ]; then
    echo "env"
  else
    echo "default:${def}"
  fi
}

mask_secret_hint() {
  # mask_secret_hint "secret" -> "<empty>" | "<set,len=...>"
  local raw="${1:-}"
  if [ -z "$raw" ]; then
    echo "<empty>"
  else
    echo "<set,len=${#raw}>"
  fi
}

apply_env_alias() {
  # apply_env_alias TARGET_VAR FALLBACK_VAR
  # If TARGET_VAR is empty and FALLBACK_VAR is set, copy it.
  local TARGET_VAR=$1
  local FALLBACK_VAR=$2
  if [ -z "${!TARGET_VAR:-}" ] && [ -n "${!FALLBACK_VAR:-}" ]; then
    export "$TARGET_VAR"="${!FALLBACK_VAR}"
  fi
}

parse_booleanish() {
  # returns: true | false | empty (unknown)
  case "${1:-}" in
  true | TRUE | 1 | yes | YES | on | ON) echo "true" ;;
  false | FALSE | 0 | no | NO | off | OFF) echo "false" ;;
  *) echo "" ;;
  esac
}

mask_pg_password() {
  # postgres://user:pass@host -> postgres://user:************@host
  echo "${1:-}" | sed -E 's/(postgres(ql)?:\/\/)([^:]+):([^@]+)@/\1\3:************@/'
}

mask_redis_password() {
  # redis://user:pass@host -> redis://user:************@host
  # rediss://user:pass@host -> rediss://user:************@host
  echo "${1:-}" | sed -E 's/(redis(s)?:\/\/)([^:\/]+):([^@]+)@/\1\3:************@/'
}

# Backward-compatible aliases (old env -> new env).
# NOTE: app.config.ts uses env fallback based on commander option names:
# - `--config` -> CONFIG
# - `--collection_name` -> COLLECTION_NAME
# - `--http_request_verbose` -> HTTP_REQUEST_VERBOSE
#
# Keep a tiny bit of provenance for logs.
REDIS_CONNECTION_STRING_ORIG="${REDIS_CONNECTION_STRING:-}"
REDIS_CONNECTION_ORIG="${REDIS_CONNECTION:-}"
REDIS_URL_ORIG="${REDIS_URL:-}"
apply_env_alias CONFIG CONFIG_PATH
apply_env_alias COLLECTION_NAME DB_COLLECTION_NAME
apply_env_alias HTTP_REQUEST_VERBOSE DEBUG
# Redis env compatibility: keep consistent with DB's `MONGO_CONNECTION` handling.
apply_env_alias REDIS_CONNECTION_STRING REDIS_CONNECTION
apply_env_alias REDIS_CONNECTION_STRING REDIS_URL

# Derive SNOWFLAKE_WORKER_OFFSET from the Docker Swarm task slot when running
# multiple replicas. Swarm sets HOSTNAME to "<service>.<slot>.<task-id>" so
# each replica gets a distinct slot (1, 2, ...). Without this, every replica
# inherits the same SNOWFLAKE_WORKER_ID and produces colliding ids under load.
# Honor an explicit SNOWFLAKE_WORKER_OFFSET / NODE_APP_INSTANCE if already set.
if [ -z "${SNOWFLAKE_WORKER_OFFSET:-}" ] && [ -z "${NODE_APP_INSTANCE:-}" ]; then
  swarm_slot=$(echo "${HOSTNAME:-}" | awk -F. '{
    if (NF >= 3 && $2 ~ /^[0-9]+$/) print $2
  }')
  if [ -n "$swarm_slot" ]; then
    export SNOWFLAKE_WORKER_OFFSET="$swarm_slot"
  fi
fi

echo "Starting Mix Space"
echo "============== Entrypoint =============="
echo "- PWD: $(pwd)"
echo "- User: uid=$(id -u) gid=$(id -g)"
echo "- Node: $(node -v 2>/dev/null || echo '<node not found>')"
echo "- Args: ${*:-<none>}"
echo "============== Configurations =============="

log_kv "Listen Port" "${PORT:-2333}" "$(env_source PORT 2333)"
log_kv "Allowed Origins" "${ALLOWED_ORIGINS:-localhost}" "$(env_source ALLOWED_ORIGINS localhost)"
log_kv "Config Path" "${CONFIG:-NULL}" "$(env_source CONFIG NULL)"

# PostgreSQL summary (prefer connection strings if present)
if [ -n "${PG_URL:-}" ]; then
  log_kv "PostgreSQL" "$(mask_pg_password "$PG_URL")" "env:PG_URL"
elif [ -n "${PG_CONNECTION_STRING:-}" ]; then
  log_kv "PostgreSQL" "$(mask_pg_password "$PG_CONNECTION_STRING")" "env:PG_CONNECTION_STRING"
elif [ -n "${DATABASE_URL:-}" ]; then
  log_kv "PostgreSQL" "$(mask_pg_password "$DATABASE_URL")" "env:DATABASE_URL"
else
  pg_db="${PG_DATABASE:-mx_space}"
  pg_host="${PG_HOST:-127.0.0.1}"
  pg_port="${PG_PORT:-5432}"
  pg_user="${PG_USER:-postgres}"
  pg_auth="${pg_user}${PG_PASSWORD:+:************}@"
  log_kv "PostgreSQL" "postgres://${pg_auth}${pg_host}:${pg_port}/${pg_db}" "env:PG_*"
fi

# Redis summary
if [ -n "${REDIS_CONNECTION_STRING:-}" ]; then
  redis_conn_source="env:REDIS_CONNECTION_STRING"
  if [ -z "$REDIS_CONNECTION_STRING_ORIG" ] && [ -n "$REDIS_CONNECTION_ORIG" ]; then
    redis_conn_source="env:REDIS_CONNECTION (aliased to REDIS_CONNECTION_STRING)"
  elif [ -z "$REDIS_CONNECTION_STRING_ORIG" ] && [ -n "$REDIS_URL_ORIG" ]; then
    redis_conn_source="env:REDIS_URL (aliased to REDIS_CONNECTION_STRING)"
  fi
  log_kv "Redis" "$(mask_redis_password "$REDIS_CONNECTION_STRING")" "$redis_conn_source"
else
  redis_host="${REDIS_HOST:-127.0.0.1}"
  redis_port="${REDIS_PORT:-6379}"
  redis_pass="${REDIS_PASSWORD:-}"
  if [ -n "$redis_pass" ]; then
    log_kv "Redis" "redis://:************@${redis_host}:${redis_port}" "env:REDIS_*"
  else
    log_kv "Redis" "redis://${redis_host}:${redis_port}" "env:REDIS_*"
  fi
fi

encrypt_enable="$(parse_booleanish "${MX_ENCRYPT_ENABLE:-${ENCRYPT_ENABLE:-}}")"
if [ -z "$encrypt_enable" ] && [ -n "${MX_ENCRYPT_KEY:-${ENCRYPT_KEY:-}}" ]; then
  encrypt_enable="true"
fi
log_kv "Encryption" "${encrypt_enable:-false}" "env:MX_ENCRYPT_ENABLE/ENCRYPT_ENABLE (+key implies true)"
log_kv "Encrypt Key" "$(mask_secret_hint "${MX_ENCRYPT_KEY:-${ENCRYPT_KEY:-}}")" "env:MX_ENCRYPT_KEY/ENCRYPT_KEY"
log_kv "Encrypt Algorithm" "AES-256-GCM" "fixed"

cluster_enable="$(parse_booleanish "${CLUSTER:-}")"
log_kv "Cluster" "${cluster_enable:-false}" "$(env_source CLUSTER false)"
log_kv "Cluster Workers" "${CLUSTER_WORKERS:-<auto>}" "$(env_source CLUSTER_WORKERS '<auto>')"

log_kv "Snowflake Worker ID" "${SNOWFLAKE_WORKER_ID:-<unset>}" "$(env_source SNOWFLAKE_WORKER_ID '<unset>')"
log_kv "Snowflake Worker Offset" "${SNOWFLAKE_WORKER_OFFSET:-0}" "$(env_source SNOWFLAKE_WORKER_OFFSET 0)"

log_kv "Disable Cache" "$(parse_booleanish "${DISABLE_CACHE:-}")" "$(env_source DISABLE_CACHE false)"

log_kv "HTTP Request Verbose" "$(parse_booleanish "${HTTP_REQUEST_VERBOSE:-}")" "$(env_source HTTP_REQUEST_VERBOSE false)"
log_kv "Debug Memory Dump" "$(parse_booleanish "${DEBUG_MEMORY_DUMP:-${MX_DEBUG_MEMORY_DUMP:-}}")" "env:DEBUG_MEMORY_DUMP/MX_DEBUG_MEMORY_DUMP"

log_kv "JWT Secret" "$(mask_secret_hint "${JWT_SECRET:-${JWTSECRET:-}}")" "env:JWT_SECRET/JWTSECRET"
log_kv "JWT Expire(d)" "${JWT_EXPIRE:-<default>}" "$(env_source JWT_EXPIRE '<default>')"

log_kv "Throttle TTL" "${THROTTLE_TTL:-<default>}" "$(env_source THROTTLE_TTL '<default>')"
log_kv "Throttle Limit" "${THROTTLE_LIMIT:-<default>}" "$(env_source THROTTLE_LIMIT '<default>')"

log_kv "HTTP Cache TTL" "${CACHE_TTL:-<default>}" "$(env_source CACHE_TTL '<default>')"
log_kv "CDN Cache Header" "${CDN_CACHE_HEADER:-<unset>}" "$(env_source CDN_CACHE_HEADER '<unset>')"
log_kv "Force Cache Header" "${FORCE_CACHE_HEADER:-<unset>}" "$(env_source FORCE_CACHE_HEADER '<unset>')"

log_kv "Disable Telemetry" "$(parse_booleanish "${MX_DISABLE_TELEMETRY:-}")" "$(env_source MX_DISABLE_TELEMETRY false)"

echo "============================================"

# Allow overriding the container command, e.g. `docker run ... bash` or
# `docker run ... node migrate.mjs` (the dedicated mx-migrate sidecar). When
# the command is overridden we skip auto-migrate — that path is for explicit
# operator control.
if [ "${1:-}" != "" ] && [[ "${1:-}" != -* ]]; then
  echo "Exec: $*"
  exec "$@"
fi

# Default path: launch main.mjs. Run pending schema migrations first so that
# single-instance docker users and orchestrators without a release-phase hook
# (Dokploy, plain `docker run`, swarm without dependency conditions) just
# work. Multi-replica is safe because migrate.mjs takes a Postgres advisory
# lock — racing replicas serialize, only the first applies, the rest no-op.
# Set MX_AUTO_MIGRATE=false to opt out (e.g. when a dedicated mx-migrate
# sidecar in compose owns this responsibility).
if [ "$(parse_booleanish "${MX_AUTO_MIGRATE:-true}")" = "true" ]; then
  echo "Running database migrations (advisory-locked)…"
  if ! node migrate.mjs; then
    echo "Migration failed. Aborting." >&2
    exit 1
  fi
else
  echo "Skipping auto-migrate (MX_AUTO_MIGRATE=${MX_AUTO_MIGRATE})"
fi

echo "Exec: node main.mjs ${*:-<none>}"
exec node main.mjs "$@"
