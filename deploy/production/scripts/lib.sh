#!/usr/bin/env bash
# Shared helpers for the Assam Tea Mandi production kit. Source, do not run.
#
# Safety model (docs/98, section 10):
# - every path the kit writes lives under the ATM-owned prefixes below;
# - systemctl is only ever called for atm-* units (atm_systemctl);
# - nothing here calls apt, pm2, nginx reload/restart, reboot or Docker;
# - scripts default to a dry run and need --apply to change anything.
set -Eeuo pipefail
umask 027
# The settings below are used by the scripts that source this file.
# shellcheck disable=SC2034
{

# ATM_PREFIX is a sandbox root for tests only; it is empty on the server.
ATM_PREFIX="${ATM_PREFIX:-}"
ATM_HOME="$ATM_PREFIX/opt/atm"
ATM_ETC="$ATM_PREFIX/etc/atm"
ATM_BACKUPS="$ATM_PREFIX/var/backups/atm"
ATM_PGDATA="${ATM_PGDATA:-$ATM_PREFIX/var/lib/atm-postgres/17/data}"
ATM_PGSOCK="${ATM_PGSOCK:-$ATM_PREFIX/run/atm-postgresql}"
ATM_PGPORT=5433
ATM_DB=atm
ATM_DB_OSUSER="${ATM_DB_OSUSER:-atmdb}"
ATM_USER=atm
ATM_RELEASES="$ATM_HOME/releases"
ATM_CURRENT="$ATM_HOME/current"
ATM_REPO="$ATM_HOME/repo"
ATM_BIN="$ATM_HOME/bin"
ATM_RUNTIME="$ATM_HOME/runtime"
ATM_NODE_DIR="$ATM_RUNTIME/node"
ATM_PNPM="$ATM_RUNTIME/bin/pnpm"
ATM_PG_HOME="$ATM_HOME/pgsql"
ATM_PG_BIN="${ATM_PG_BIN:-$ATM_PG_HOME/current/usr/lib/postgresql/17/bin}"
ATM_PG_LIB="${ATM_PG_LIB:-$ATM_PG_HOME/current/usr/lib/x86_64-linux-gnu}"
ATM_DEPLOY_LOG="$ATM_HOME/deployments.log"
ATM_LOCK="$ATM_HOME/deploy.lock"
ATM_APP_UNITS=(atm-api.service atm-web.service atm-admin.service)
ATM_PORTS=(3400 3401 4400 5433)
ATM_KEEP_RELEASES="${ATM_KEEP_RELEASES:-3}"
}

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() {
  log "ERROR: $*"
  exit 1
}

# run CMD...: execute only with ATM_APPLY=1; otherwise print what would run.
run() {
  if [[ "${ATM_APPLY:-0}" == 1 ]]; then
    log "+ $*"
    "$@"
  else
    log "[dry-run] $*"
  fi
}

parse_apply_flag() {
  ATM_APPLY=0
  for arg in "$@"; do [[ "$arg" == --apply ]] && ATM_APPLY=1; done
  export ATM_APPLY
}

require_root() { [[ "${ATM_TEST:-0}" == 1 || "$(id -u)" == 0 ]] || die "run as root"; }

require_ubuntu_2404() {
  [[ "${ATM_TEST:-0}" == 1 ]] && return 0
  # shellcheck disable=SC1091
  . /etc/os-release
  [[ "${ID:-}" == ubuntu && "${VERSION_ID:-}" == 24.04 ]] || die "expected Ubuntu 24.04"
}

is_sha() { [[ "$1" =~ ^[0-9a-f]{40}$ ]]; }

atm_unit_allowed() {
  case "$1" in
    atm-*.service | atm-*.timer | atm.target | atm.slice) return 0 ;;
    *) return 1 ;;
  esac
}

# The only way the kit talks to systemd. Refuses any unit that is not ATM's.
atm_systemctl() {
  local verb="$1"
  shift
  case "$verb" in
    start | stop | restart | try-restart | enable | disable | is-active | is-enabled | status | show | reset-failed) ;;
    daemon-reload) ;; # rereads unit files; never restarts a running service
    *) die "systemctl $verb is not permitted by the ATM kit" ;;
  esac
  local unit
  for unit in "$@"; do
    [[ "$unit" == -* ]] && continue
    atm_unit_allowed "$unit" || die "refusing to touch non-ATM unit: $unit"
  done
  systemctl "$verb" "$@"
}

# Refuse to remove anything that is not an ATM release directory.
safe_remove_release() {
  local dir="$1" name
  name="$(basename "$dir")"
  [[ "$(dirname "$dir")" == "$ATM_RELEASES" ]] || die "not under $ATM_RELEASES: $dir"
  is_sha "$name" || [[ "$name" =~ ^[0-9a-f]{40}\.tmp$ ]] || die "not a release name: $name"
  [[ "$(readlink -f "$ATM_CURRENT" 2>/dev/null || true)" != "$(readlink -f "$dir")" ]] ||
    die "refusing to remove the active release"
  run rm -rf -- "$dir"
}

current_release() { basename "$(readlink -f "$ATM_CURRENT" 2>/dev/null || echo none)"; }

# Atomically point current at a release directory.
switch_release() {
  local target="$1"
  [[ -d "$target" ]] || die "release missing: $target"
  run ln -sfn "$target" "$ATM_HOME/current.next"
  run mv -T "$ATM_HOME/current.next" "$ATM_CURRENT"
}

# psql/pg_dump in the ATM cluster only, as its own OS user, over its own socket.
atm_pg() {
  local tool="$1"
  shift
  if [[ "$(id -un)" == "$ATM_DB_OSUSER" ]]; then
    LD_LIBRARY_PATH="$ATM_PG_LIB" "$ATM_PG_BIN/$tool" -h "$ATM_PGSOCK" -p "$ATM_PGPORT" "$@"
  else
    runuser -u "$ATM_DB_OSUSER" -- env LD_LIBRARY_PATH="$ATM_PG_LIB" \
      "$ATM_PG_BIN/$tool" -h "$ATM_PGSOCK" -p "$ATM_PGPORT" "$@"
  fi
}

applied_migrations() {
  atm_pg psql -d "$ATM_DB" -XAtc "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name" 2>/dev/null || true
}

http_status() { curl -s -o /dev/null -m 5 -w '%{http_code}' "$1" || true; }

# Loopback health of the three ATM services. Returns non-zero on failure.
health_check() {
  local deadline=$((SECONDS + ${ATM_HEALTH_TIMEOUT:-90})) api web admin ready
  while ((SECONDS < deadline)); do
    api="$(http_status http://127.0.0.1:4400/v1/health)"
    web="$(http_status http://127.0.0.1:3400/)"
    admin="$(http_status http://127.0.0.1:3401/login)"
    if [[ "$api" == 200 && "$web" == 200 && "$admin" =~ ^(200|307|308)$ ]]; then
      ready="$(curl -s -m 10 http://127.0.0.1:4400/v1/health/ready || true)"
      if [[ "$ready" == *'"database":"ok"'* ]]; then
        if [[ "$ready" == *'"email":"ok"'* || "${ATM_ALLOW_EMAIL_NOT_READY:-0}" == 1 ]]; then
          log "health: api=$api web=$web admin=$admin readiness ok"
          return 0
        fi
      fi
    fi
    sleep 3
  done
  log "health failed: api=${api:-?} web=${web:-?} admin=${admin:-?} ready=${ready:-?}"
  return 1
}

# Port is free, or held by a process of an ATM unit (re-deploys).
port_available_for_atm() {
  local port="$1" line pid unit
  line="$(ss -Hltnp "sport = :$port" 2>/dev/null | head -1)"
  [[ -z "$line" ]] && return 0
  pid="$(grep -oE 'pid=[0-9]+' <<<"$line" | head -1 | cut -d= -f2)"
  unit="$(ps -o unit= -p "$pid" 2>/dev/null | tr -d ' ')"
  [[ "$unit" == atm-*.service ]]
}

record_deployment() {
  local result="$1" sha="$2" previous="$3" note="${4:-}"
  local line
  line="$(printf '{"time":"%s","result":"%s","release":"%s","previous":"%s","operator":"%s","note":"%s"}' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$result" "$sha" "$previous" "${SUDO_USER:-$(id -un)}" "$note")"
  if [[ "${ATM_APPLY:-0}" == 1 ]]; then
    printf '%s\n' "$line" >>"$ATM_DEPLOY_LOG"
  else
    log "[dry-run] would record: $line"
  fi
}
