#!/usr/bin/env bash
# Read-only overview of the ATM stack. Changes nothing.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
echo "current release: $(current_release)"
for unit in atm-postgres.service "${ATM_APP_UNITS[@]}" atm-backup.timer atm-prune.timer; do
  printf '%-22s %s\n' "$unit" "$(atm_systemctl is-active "$unit" 2>/dev/null || true)"
done
for unit in atm-postgres.service "${ATM_APP_UNITS[@]}"; do
  printf '%-22s memory %s\n' "$unit" "$(atm_systemctl show -p MemoryCurrent --value "$unit" 2>/dev/null || echo '?')"
done
printf 'api liveness %s  web %s  admin %s\n' "$(http_status http://127.0.0.1:4400/v1/health)" \
  "$(http_status http://127.0.0.1:3400/)" "$(http_status http://127.0.0.1:3401/login)"
printf 'readiness %s\n' "$(curl -s -m 10 http://127.0.0.1:4400/v1/health/ready || echo unavailable)"
echo "latest backups:"
find "$ATM_BACKUPS" -maxdepth 1 -name 'atm-*.dump' -printf '  %TY-%Tm-%Td %TH:%TM  %s bytes  %f\n' 2>/dev/null | sort -r | head -5
echo "recent deployments:"
tail -5 "$ATM_DEPLOY_LOG" 2>/dev/null | sed 's/^/  /'
grep -E '^(MemAvailable|MemTotal):' /proc/meminfo
cut -d' ' -f1-3 /proc/loadavg
df -h "$ATM_HOME" | tail -1
