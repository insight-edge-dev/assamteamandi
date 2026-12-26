#!/usr/bin/env bash
# Switches /opt/atm/current back to an earlier, already-built release and
# restarts the ATM services only. Code only: the database is never changed.
# Dry run unless --apply.
#
#   sudo /opt/atm/bin/rollback.sh [<sha>] [--apply] [--accept-conditional]
#
# Without <sha> the target is the previous release in deployments.log.
# The migrations applied since the target release are classified from the
# current release's SQL: additive proceeds; conditional needs
# --accept-conditional after review; breaking is refused (the older code
# cannot run on this schema): restore a backup instead (restore.sh).
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root

target=""
accept_conditional=0
for arg in "$@"; do
  case "$arg" in
    --apply) ;;
    --accept-conditional) accept_conditional=1 ;;
    *) is_sha "$arg" && target="$arg" || die "unknown argument: $arg" ;;
  esac
done
current="$(current_release)"
[[ "$current" != none ]] || die "nothing is deployed"
if [[ -z "$target" ]]; then
  target="$(grep '"result":"success"' "$ATM_DEPLOY_LOG" 2>/dev/null | tail -1 | sed -n 's/.*"previous":"\([0-9a-f]\{40\}\)".*/\1/p')"
  [[ -n "$target" ]] || die "no previous release recorded; pass a commit sha"
fi
[[ "$target" != "$current" ]] || die "$target is already current"
release="$ATM_RELEASES/$target"
[[ -f "$release/.atm-build-complete" ]] || die "release $target is not a complete build on this host"

if [[ "$ATM_APPLY" == 1 ]]; then
  exec 9>"$ATM_LOCK"
  flock -n 9 || die "another deploy or rollback is running"
fi

node="$ATM_NODE_DIR/bin/node"
applied="$(mktemp)"
trap 'rm -f "$applied"' EXIT
applied_migrations >"$applied"
plan="$("$node" "$here/migrations.mjs" plan "$release/apps/api/prisma/migrations" "$applied" "$ATM_RELEASES/$current/apps/api/prisma/migrations")"
class="$(printf '%s' "$plan" | "$node" -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s);for(const m of p.extra)console.error(`since target: ${m.class} ${m.name}`);for(const r of p.reasons)console.error(`  ${r}`);process.stdout.write(p.extraClass)})')"
pending="$(printf '%s' "$plan" | "$node" -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(String(JSON.parse(s).pending.length)))')"
((pending == 0)) || die "target release has migrations the database lacks; deploy it with deploy.sh instead"
case "$class" in
  additive) ;;
  conditional) ((accept_conditional)) || die "conditional migrations since $target: review them, then re-run with --accept-conditional" ;;
  *) die "breaking migrations since $target: the older code cannot run on this schema. Use restore.sh with an earlier backup (owner approval)" ;;
esac

log "rollback $current -> $target (migrations since target: $class)"
switch_release "$release"
run atm_systemctl restart atm-api.service
run atm_systemctl restart atm-web.service atm-admin.service
if [[ "$ATM_APPLY" == 1 ]] && ! health_check; then
  log "target unhealthy; returning to $current"
  switch_release "$ATM_RELEASES/$current"
  run atm_systemctl restart "${ATM_APP_UNITS[@]}"
  record_deployment rollback-failed "$target" "$current" "target unhealthy"
  die "rollback to $target failed; $current restored"
fi
record_deployment rollback "$target" "$current" "migrations since target: $class"
log "serving $target"
