#!/usr/bin/env bash
# Manual production deploy of one exact commit. Dry run unless --apply.
#
#   sudo /opt/atm/bin/deploy.sh <40-hex commit> [--apply]
#        [--stage=infrastructure|launch] [--accept-conditional]
#        [--allow-breaking] [--allow-email-not-ready]
#
#  1 lock             one deploy at a time (flock)
#  2 preflight        memory, disk, load, ports, ATM PostgreSQL up
#  3 fetch            git fetch into /opt/atm/repo; the commit must exist
#                     (and be reachable from ATM_DEPLOY_REF when set)
#  4 extract          git archive into releases/<sha>.tmp; no .env allowed
#  5 configuration    check.mjs from that commit, with file permissions
#  6 migration plan   classify pending migrations (scripts/migrations.mjs);
#                     conditional needs --accept-conditional, breaking needs
#                     --allow-breaking (services are stopped first)
#  7 backup           pg_dump labelled pre-deploy-<sha>, restore-verified
#  8 build            pnpm install --frozen-lockfile, prisma generate, API,
#                     web, Admin: sequential, as user atm, in atm-build.slice
#                     (MemoryMax 2.5G, CPUQuota 100%, nice 19, idle I/O)
#  9 artifacts        dist/src/main.js and both .next/BUILD_ID present
# 10 migrate          prisma migrate deploy as atm_owner (migrate.env)
# 11 switch           atomic symlink swap of /opt/atm/current
# 12 restart          atm-api, atm-web, atm-admin only (never anything else)
# 13 health           loopback liveness and readiness (database and email)
# 14 record           deployments.log; old releases pruned (keep 3)
# Every Node.js step uses the private runtime in /opt/atm/runtime, never the
# host's global Node.js; the first build step proves it.
# On a failed health check the previous release is restored automatically
# when every applied migration was additive (or conditional and accepted);
# after breaking migrations the ATM services are stopped and restore.sh is
# the documented path (owner approval).
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root

sha="${1:-}"
is_sha "$sha" || die "usage: deploy.sh <40-character commit sha> [--apply] [options]"
stage=infrastructure
accept_conditional=0
allow_breaking=0
for arg in "${@:2}"; do
  case "$arg" in
    --apply) ;;
    --stage=infrastructure | --stage=launch) stage="${arg#--stage=}" ;;
    --accept-conditional) accept_conditional=1 ;;
    --allow-breaking) allow_breaking=1 ;;
    --allow-email-not-ready) export ATM_ALLOW_EMAIL_NOT_READY=1 ;;
    *) die "unknown argument: $arg" ;;
  esac
done

release="$ATM_RELEASES/$sha"
staging="$release.tmp"
previous="$(current_release)"
switched=0

# 1. Lock.
if [[ "$ATM_APPLY" == 1 ]]; then
  exec 9>"$ATM_LOCK"
  flock -n 9 || die "another deploy or rollback is running"
fi
log "deploy $sha (stage=$stage, apply=$ATM_APPLY, current=$previous)"
[[ "$previous" != "$sha" ]] || die "$sha is already the current release"

# 2. Resource preflight: never start a build that could starve other workloads.
mem_kb="$(awk '/^MemAvailable:/{print $2}' "${ATM_MEMINFO:-/proc/meminfo}")"
load="$(cut -d' ' -f1 "${ATM_LOADAVG:-/proc/loadavg}")"
disk_kb="$(df -Pk "$ATM_HOME" | awk 'NR==2{print $4}')"
((mem_kb >= ${ATM_MIN_MEM_KB:-3670016})) || die "MemAvailable $((mem_kb / 1024)) MiB is below 3.5 GiB; deploy later"
((disk_kb >= ${ATM_MIN_DISK_KB:-8388608})) || die "free disk $((disk_kb / 1024)) MiB is below 8 GiB"
awk -v l="$load" -v max="${ATM_MAX_LOAD:-1.5}" 'BEGIN{exit !(l < max)}' || die "load average $load is too high; deploy later"
for port in "${ATM_PORTS[@]}"; do
  port_available_for_atm "$port" || die "port $port is held by a non-ATM process"
done
if [[ "$ATM_APPLY" == 1 ]]; then
  # shellcheck source=../versions.env
  . "$([[ -f "$here/versions.env" ]] && echo "$here/versions.env" || echo "$here/../versions.env")"
  require_private_node "$NODE_VERSION"
fi
atm_systemctl is-active --quiet atm-postgres.service || die "atm-postgres.service is not running"

fail() {
  log "deploy failed: $*"
  if ((switched)) && [[ "$previous" == none ]]; then
    # First deploy: there is nothing to return to. Leave no half-active release
    # behind, so that the same commit can be deployed again after the fix.
    run atm_systemctl stop "${ATM_APP_UNITS[@]}"
    run rm -f -- "$ATM_CURRENT"
    record_deployment failed "$sha" "$previous" "first deploy: $*"
    die "first deploy failed: ATM services stopped, no release is current. The build and the migrated database are kept; fix the cause and re-run deploy.sh"
  fi
  if ((switched)); then
    if [[ "$plan_class" == additive || ("$plan_class" == conditional && "$accept_conditional" == 1) ]] && [[ "$previous" != none ]]; then
      log "restoring previous release $previous (applied migrations: $plan_class)"
      switch_release "$ATM_RELEASES/$previous"
      restart_apps || log "a service did not restart; checking health"
      if [[ "$ATM_APPLY" != 1 ]] || health_check; then
        record_deployment rolled-back "$sha" "$previous" "$*"
        die "deploy of $sha failed and $previous is serving again"
      fi
      record_deployment failed "$sha" "$previous" "rollback unhealthy: $*"
      die "previous release is unhealthy too; see docs/99 section 5"
    fi
    run atm_systemctl stop "${ATM_APP_UNITS[@]}"
    record_deployment failed-needs-restore "$sha" "$previous" "$*"
    die "breaking migrations were applied: ATM services stopped. Restore with restore.sh and the pre-deploy-${sha:0:12} backup (owner approval)"
  fi
  [[ "$ATM_APPLY" == 1 && -d "$staging" ]] && rm -rf -- "$staging"
  record_deployment failed "$sha" "$previous" "$*"
  exit 1
}
plan_class=additive

# 3. Fetch (as atm; the public repository needs no credentials).
run runuser -u "$ATM_USER" -- git -C "$ATM_REPO" fetch --prune --quiet origin
if [[ "$ATM_APPLY" == 1 ]]; then
  runuser -u "$ATM_USER" -- git -C "$ATM_REPO" cat-file -e "$sha^{commit}" 2>/dev/null || fail "commit $sha not found in origin"
  if [[ -n "${ATM_DEPLOY_REF:-}" ]]; then
    runuser -u "$ATM_USER" -- git -C "$ATM_REPO" merge-base --is-ancestor "$sha" "$ATM_DEPLOY_REF" ||
      fail "commit $sha is not reachable from $ATM_DEPLOY_REF"
  fi
fi

# 4. Extract a clean tree (no .git, no ignored files).
if [[ -d "$release" && -f "$release/.atm-build-complete" ]]; then
  log "reusing existing build $release"
  reuse=1
else
  reuse=0
  [[ ! -e "$staging" ]] || run rm -rf -- "$staging"
  run install -d -o "$ATM_USER" -g "$ATM_USER" -m 0755 "$staging"
  run runuser -u "$ATM_USER" -- bash -c 'git -C "$1" archive --format=tar "$2" | tar -x -C "$3"' _ "$ATM_REPO" "$sha" "$staging"
fi
tree="$staging"
((reuse)) && tree="$release"
if [[ "$ATM_APPLY" == 1 ]]; then
  [[ -z "$(find "$tree" -maxdepth 3 -name '.env' -print -quit)" ]] || fail "release contains a .env file"
  [[ -f "$tree/deploy/production/check.mjs" ]] || fail "commit $sha does not contain the production kit"
fi

# 5. Configuration preflight from the commit being deployed (names only).
node="$ATM_NODE_DIR/bin/node"
if [[ "$ATM_APPLY" == 1 ]]; then
  "$node" "$tree/deploy/production/check.mjs" --stage="$stage" --dir="$ATM_ETC" --permissions || fail "configuration check blocked"
else
  log "[dry-run] would run check.mjs --stage=$stage --permissions"
fi

# 6. Migration plan against the live database.
applied="$(mktemp)"
plan_file="$(mktemp)"
trap 'rm -f "$applied" "$plan_file"' EXIT
applied_migrations >"$applied"
if [[ -d "$tree/apps/api/prisma/migrations" ]]; then
  newer=()
  [[ "$previous" != none ]] && newer=("$ATM_RELEASES/$previous/apps/api/prisma/migrations")
  "$node" "$here/migrations.mjs" plan "$tree/apps/api/prisma/migrations" "$applied" "${newer[@]}" >"$plan_file" || fail "migration plan failed"
  plan_class="$("$node" -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(p.pendingClass)' "$plan_file")"
  extra="$("$node" -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String(p.extra.length))' "$plan_file")"
  "$node" -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const m of p.pending)console.error(`pending ${m.class} ${m.name}`);for(const r of p.reasons)console.error(`  ${r}`)' "$plan_file"
  ((extra == 0)) || fail "the database has migrations this commit does not know (an older release): use rollback.sh"
elif [[ "$ATM_APPLY" == 1 ]]; then
  fail "no migrations directory in the release"
fi
if [[ "$previous" == none && "$plan_class" != additive ]]; then
  # First deploy: no earlier code exists that the new schema could break.
  log "first deploy: accepting $plan_class migrations (no previous release)"
  accept_conditional=1
  allow_breaking=1
fi
case "$plan_class" in
  additive) ;;
  conditional) ((accept_conditional)) || fail "conditional migrations pending: review them, then re-run with --accept-conditional" ;;
  breaking) ((allow_breaking)) || fail "breaking migrations pending: plan downtime, then re-run with --allow-breaking" ;;
esac

# 7. Backup before anything changes, proven restorable.
# Only a true first deploy may find an empty database; backup.sh still proves it.
backup_args=(--apply --verify "--label=pre-deploy-${sha:0:12}")
if [[ "$previous" == none ]] && ! grep -qs '"result":"success"' "$ATM_DEPLOY_LOG"; then
  backup_args+=(--allow-empty)
fi
run runuser -u "$ATM_DB_OSUSER" -- "$here/backup.sh" "${backup_args[@]}" || fail "pre-deploy backup failed"

# 8. Builds: sequential, capped, unprivileged.
build() { # env-file description command...
  local envfile="$1" what="$2"
  shift 2
  local -a props=(--uid="$ATM_USER" --gid="$ATM_USER" --slice=atm-build.slice --wait --pipe --collect --quiet
    -p MemoryHigh=2G -p MemoryMax=2560M -p CPUQuota=100% -p CPUWeight=20 -p Nice=19
    -p OOMScoreAdjust=900 # if the host ever runs short, the build goes first
    -p IOSchedulingClass=idle -p RuntimeMaxSec=2400 -p NoNewPrivileges=yes -p PrivateTmp=yes
    -p "WorkingDirectory=$staging"
    -E HOME="$ATM_HOME" -E "PATH=$ATM_RUNTIME/bin:$ATM_NODE_DIR/bin:/usr/bin:/bin"
    -E "COREPACK_HOME=$ATM_RUNTIME/corepack" -E COREPACK_ENABLE_NETWORK=0 -E COREPACK_ENABLE_AUTO_PIN=0
    -E "XDG_CACHE_HOME=$ATM_HOME/cache" -E "npm_config_store_dir=$ATM_HOME/pnpm-store"
    -E NODE_OPTIONS=--max-old-space-size=1536 -E CI=true -E NEXT_TELEMETRY_DISABLED=1)
  [[ -n "$envfile" ]] && props+=(-p "EnvironmentFile=$envfile")
  log "build: $what"
  run systemd-run "${props[@]}" -- "$@" || fail "build step failed: $what"
}
if ((!reuse)); then
  build "" "private runtime check" env node -e 'const d = require("fs").realpathSync(process.argv[1]); if (process.version !== process.argv[2] || !process.execPath.startsWith(d + "/")) { console.error("wrong Node.js: " + process.execPath + " " + process.version); process.exit(1); }' "$ATM_NODE_DIR" "v${NODE_VERSION:-}"
  build "" "dependencies" "$ATM_PNPM" install --frozen-lockfile --store-dir "$ATM_HOME/pnpm-store"
  build "" "prisma client" env DATABASE_URL=postgresql://build@127.0.0.1:5433/atm "$ATM_PNPM" db:generate
  build "" "api" "$ATM_PNPM" --filter @assam/api build
  build "$ATM_ETC/web.env" "web" "$ATM_PNPM" --filter @assam/web build
  build "$ATM_ETC/admin.env" "admin" "$ATM_PNPM" --filter @assam/admin build

  # 9. Artifacts.
  if [[ "$ATM_APPLY" == 1 ]]; then
    for artifact in apps/api/dist/src/main.js apps/web/.next/BUILD_ID apps/admin/.next/BUILD_ID; do
      [[ -s "$staging/$artifact" ]] || fail "missing build artifact $artifact"
    done
    for app in web admin; do install -d -o "$ATM_USER" -g "$ATM_USER" -m 0750 "$staging/apps/$app/.next/cache"; done
    touch "$staging/.atm-build-complete"
  fi
  run mv -T "$staging" "$release"
fi

# 10. Migrations (owner role; services keep running unless breaking).
if [[ "$plan_class" == breaking ]]; then
  run atm_systemctl stop "${ATM_APP_UNITS[@]}"
fi
migrate_props=(--uid="$ATM_USER" --gid="$ATM_USER" --slice=atm-build.slice --wait --pipe --collect --quiet
  -p "EnvironmentFile=$ATM_ETC/migrate.env" -p "WorkingDirectory=$release/apps/api" -p NoNewPrivileges=yes
  -E "PATH=$ATM_NODE_DIR/bin:/usr/bin:/bin" -E HOME="$ATM_HOME")
run systemd-run "${migrate_props[@]}" -- "$release/apps/api/node_modules/.bin/prisma" migrate deploy || fail "prisma migrate deploy failed"
run atm_pg psql -X -q -d "$ATM_DB" -c 'REVOKE ALL ON TABLE public._prisma_migrations FROM atm_app'

# 11-12. Switch and restart ATM services only.
switch_release "$release"
switched=1
restart_apps || fail "ATM services did not restart"

# 13. Health.
if [[ "$ATM_APPLY" == 1 ]]; then
  health_check || fail "health check failed"
fi

# 14. Record and prune.
record_deployment success "$sha" "$previous" "stage=$stage migrations=$plan_class"
keep=("$sha" "$previous")
mapfile -t old < <(find "$ATM_RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' 2>/dev/null | sort -rn | cut -d' ' -f2- | tail -n +"$((ATM_KEEP_RELEASES + 1))")
for name in "${old[@]}"; do
  [[ " ${keep[*]} " == *" $name "* ]] && continue
  safe_remove_release "$ATM_RELEASES/$name"
done
log "deployed $sha (previous $previous)"
