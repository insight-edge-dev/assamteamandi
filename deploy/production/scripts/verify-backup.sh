#!/usr/bin/env bash
# Proves a dump restores: checksum, then a full pg_restore into a scratch
# database INSIDE THE ATM INSTANCE ONLY (atm_verify_<time>), a comparison of
# table count and applied migrations, then the scratch database is dropped.
# Dry run unless --apply.
#
#   verify-backup.sh /var/backups/atm/atm-<time>-<label>.dump --apply
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
dump="${1:-}"
[[ "$dump" == "$ATM_BACKUPS"/atm-*.dump ]] || die "usage: verify-backup.sh $ATM_BACKUPS/atm-<...>.dump [--apply]"
# Backups belong to the instance user: switch to it when started as root.
if [[ "$(id -u)" == 0 ]]; then exec runuser -u "$ATM_DB_OSUSER" -- "$0" "$@"; fi
umask 077
if [[ "$ATM_APPLY" != 1 ]]; then
  log "[dry-run] would verify $dump in a scratch database"
  exit 0
fi
[[ -f "$dump" ]] || die "no such dump: $dump"
(cd "$(dirname "$dump")" && sha256sum -c --quiet "$(basename "$dump").sha256") || die "checksum mismatch"

scratch="atm_verify_$(date -u +%Y%m%d%H%M%S)"
[[ "$scratch" =~ ^atm_verify_[0-9]{14}$ ]] || die "bad scratch name"
cleanup() { atm_pg dropdb --if-exists "$scratch" >/dev/null 2>&1 || true; }
trap cleanup EXIT

atm_pg createdb --template=template0 --encoding=UTF8 "$scratch"
atm_pg pg_restore --exit-on-error --no-owner --no-privileges --dbname="$scratch" "$dump"

expected_tables="$(atm_pg pg_restore --list "$dump" | grep -c ' TABLE public ' || true)"
restored_tables="$(atm_pg psql -d "$scratch" -XAtc "select count(*) from pg_tables where schemaname='public'")"
migrations="$(atm_pg psql -d "$scratch" -XAtc "select count(*) from _prisma_migrations where finished_at is not null and rolled_back_at is null")"
[[ "$expected_tables" == "$restored_tables" ]] || die "table count differs: dump $expected_tables, restored $restored_tables"
((migrations > 0)) || die "restored database has no applied migrations"
log "verified $dump: $restored_tables tables, $migrations migrations restored into $scratch (dropped)"
