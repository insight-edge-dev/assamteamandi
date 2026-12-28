#!/usr/bin/env bash
# Removes Assam Tea Mandi from this host without touching anything else.
# Dry run unless --apply; needs --confirm=REMOVE_ATM. Data (database files and
# backups) is kept unless --purge-data is also given.
#
#   sudo /opt/atm/bin/remove-atm.sh --confirm=REMOVE_ATM [--apply] [--reload-nginx] [--purge-data]
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
[[ " $* " == *" --confirm=REMOVE_ATM "* ]] || die "add --confirm=REMOVE_ATM"
purge=0
[[ " $* " == *" --purge-data "* ]] && purge=1

# 1. Edge first, so no request reaches a stopping service.
run rm -f "$ATM_PREFIX/etc/nginx/sites-enabled/zz-assamteamandi.conf"
if [[ " $* " == *" --reload-nginx "* ]]; then
  run nginx -t
  run systemctl reload nginx.service
fi
# 2. ATM units only.
units=(atm-backup.timer atm-prune.timer atm-admin.service atm-web.service atm-api.service atm-postgres.service atm.target)
run atm_systemctl disable --now "${units[@]}"
run atm_systemctl reset-failed "${units[@]}" || true # leave no failed entry behind
for unit in "${units[@]}" atm-backup.service atm-prune.service atm-runtime.slice atm-build.slice atm.slice; do
  run rm -f "$ATM_PREFIX/etc/systemd/system/$unit"
done
run atm_systemctl daemon-reload
# 3. Code, runtime and configuration (a config archive is written first).
run "$here/config-backup.sh" --apply
run rm -rf -- "$ATM_PREFIX/opt/atm" "$ATM_PREFIX/etc/nginx/atm" "$ATM_PREFIX/var/www/atm-acme" "$ATM_PREFIX/etc/atm"
# 4. Data, only on request.
if ((purge)); then
  run rm -rf -- "$ATM_PREFIX/var/lib/atm-postgres" "$ATM_PREFIX/var/backups/atm"
  run userdel atm
  run userdel atmdb
else
  log "kept: /var/lib/atm-postgres, /var/backups/atm, /var/backups/atm-config, users atm and atmdb"
fi
log "certificates atm-web, atm-admin, atm-api remain in certbot: remove with 'certbot delete --cert-name <name>' after approval"
