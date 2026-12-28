#!/usr/bin/env bash
# Restores the ATM database from a verified dump. Owner approval required.
# Dry run unless --apply; also needs --confirm=RESTORE_ATM_DATABASE.
#
#   restore.sh /var/backups/atm/atm-<time>-<label>.dump --confirm=RESTORE_ATM_DATABASE --apply
#
# Add --expect-empty only to return to the empty state from before the first
# deploy (its pre-deploy dump): the dump must then be provably empty, and the
# ATM services stay stopped because there is no schema for them to use.
#
# Steps: verify the dump; stop atm-api, atm-web and atm-admin (nothing else);
# take a pre-restore backup; restore into atm_restore_<time>; swap names so
# the current database is kept as atm_before_restore_<time> (never dropped
# here); reapply grants; start the ATM services; check health.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
dump="${1:-}"
[[ "$dump" == "$ATM_BACKUPS"/atm-*.dump ]] || die "usage: restore.sh $ATM_BACKUPS/atm-<...>.dump --confirm=RESTORE_ATM_DATABASE [--apply]"
[[ " $* " == *" --confirm=RESTORE_ATM_DATABASE "* ]] || die "add --confirm=RESTORE_ATM_DATABASE"
verify_args=(--apply)
[[ " $* " == *" --expect-empty "* ]] && verify_args+=(--expect-empty)

stamp="$(date -u +%Y%m%d%H%M%S)"
fresh="atm_restore_$stamp"
kept="atm_before_restore_$stamp"

run "$here/verify-backup.sh" "$dump" "${verify_args[@]}"
run atm_systemctl stop atm-admin.service atm-web.service atm-api.service
run "$here/backup.sh" --apply --label=pre-restore
run atm_pg createdb --template=template0 --encoding=UTF8 --owner=atm_owner "$fresh"
run atm_pg pg_restore --exit-on-error --no-owner --no-privileges --role=atm_owner --dbname="$fresh" "$dump"
run atm_pg psql -X -d postgres -v ON_ERROR_STOP=1 -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$ATM_DB' and pid <> pg_backend_pid()"
run atm_pg psql -X -d postgres -v ON_ERROR_STOP=1 -c "alter database $ATM_DB rename to $kept"
run atm_pg psql -X -d postgres -v ON_ERROR_STOP=1 -c "alter database $fresh rename to $ATM_DB"
run atm_pg psql -X -q -d postgres \
  -v owner_password_file="$ATM_ETC/secrets/db-owner.password" \
  -v app_password_file="$ATM_ETC/secrets/db-app.password" \
  -f "$ATM_ETC/postgresql/roles.sql"
if [[ " ${verify_args[*]} " == *" --expect-empty "* ]]; then
  record_deployment restore "$(current_release)" "$(current_release)" "empty database from $(basename "$dump"); previous data kept as $kept"
  log "restored the empty pre-deploy database. ATM services stay stopped; deploy again with deploy.sh. Previous database kept as $kept."
  exit 0
fi
clear_start_limits
run atm_systemctl start atm-api.service atm-web.service atm-admin.service
if [[ "$ATM_APPLY" == 1 ]]; then
  health_check || die "services unhealthy after restore; previous data kept as $kept"
fi
record_deployment restore "$(current_release)" "$(current_release)" "from $(basename "$dump"); previous data kept as $kept"
log "restored. Previous database kept as $kept; drop it only after owner review."
