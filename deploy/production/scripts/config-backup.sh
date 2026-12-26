#!/usr/bin/env bash
# Archives ATM configuration (env files, secrets, PostgreSQL and Nginx ATM
# files, unit files) to /var/backups/atm-config (root only, 0600). The archive
# contains secrets: never copy it anywhere without owner approval.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
umask 077
out="$ATM_PREFIX/var/backups/atm-config/atm-config-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
paths=(etc/atm etc/nginx/atm etc/nginx/sites-enabled/zz-assamteamandi.conf)
for unit in "$ATM_PREFIX"/etc/systemd/system/atm*; do [[ -e "$unit" ]] && paths+=("${unit#"$ATM_PREFIX"/}"); done
run tar -czf "$out" -C "${ATM_PREFIX:-/}" --ignore-failed-read "${paths[@]}"
log "configuration archive: $out"
