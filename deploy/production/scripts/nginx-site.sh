#!/usr/bin/env bash
# Installs the ATM Nginx files and switches one ATM host between its pending
# (ACME only) and live variants. Dry run unless --apply. Nginx is reloaded
# (graceful, no dropped connections) only with --reload, and only after
# "nginx -t" passes AND nginx-defaults.mjs proves that no other site's
# default server, listen socket or server block changed. Any failure puts the
# previous ATM state back before exiting; other sites' files are never edited.
#
#   sudo /opt/atm/bin/nginx-site.sh <web|admin|api> <pending|live> [--apply] [--reload]
#
# ATM_NGINX_SKIP_IPV6="80" (or "80 443") installs the sites without their
# IPv6 listen lines for those ports, for hosts where no other site listens on
# [::]:80 or [::]:443: ATM must not open a socket on which it would become
# the default server. nginx-defaults.mjs reports such a "new listen socket".
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
host="${1:-}" mode="${2:-}"
[[ "$host" =~ ^(web|admin|api)$ && "$mode" =~ ^(pending|live)$ ]] || die "usage: nginx-site.sh <web|admin|api> <pending|live> [--apply] [--reload]"
reload=0
[[ " $* " == *" --reload "* ]] && reload=1
kit="${ATM_KIT:-$(cd "$here/.." && pwd)}"
[[ -d "$kit/nginx/sites" ]] || kit="$ATM_CURRENT/deploy/production"
etc="$ATM_PREFIX/etc/nginx/atm"
entry="$ATM_PREFIX/etc/nginx/sites-enabled/zz-assamteamandi.conf"
node="$ATM_NODE_DIR/bin/node"

for file in edge-key.conf gate-map.conf web-access.conf admin-access.conf api-access.conf robots.conf; do
  [[ -s "$etc/private/$file" || "$ATM_APPLY" != 1 ]] || die "missing $etc/private/$file (gate-access.sh init writes gate-map.conf; the others: nginx/private/*.example)"
done
if [[ "$mode" == live && "$ATM_APPLY" == 1 ]]; then
  [[ -s "/etc/letsencrypt/live/atm-$host/fullchain.pem" ]] || die "certificate atm-$host does not exist yet"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
if [[ "$ATM_APPLY" == 1 ]]; then
  nginx -T >"$work/before.txt" 2>/dev/null || die "nginx -T failed before any change"
  # Everything this script overwrites, not only the links: a broken ATM file
  # left on disk would block the next reload of every site on this server.
  managed=(atm.conf snippets sites enabled)
  install -d -m 0700 "$work/saved"
  for item in "${managed[@]}"; do
    [[ ! -e "$etc/$item" ]] || cp -a "$etc/$item" "$work/saved/$item"
  done
  had_entry=0
  [[ -L "$entry" ]] && had_entry=1
fi

restore() {
  log "restoring previous ATM Nginx state: $*"
  for item in "${managed[@]}"; do
    rm -rf -- "${etc:?}/${item:?}"
    [[ ! -e "$work/saved/$item" ]] || cp -a "$work/saved/$item" "$etc/$item"
  done
  ((had_entry)) || rm -f "$entry"
  die "$*"
}

run install -o root -g root -m 0644 "$kit/nginx/atm.conf" "$etc/atm.conf"
for file in "$kit"/nginx/snippets/*.conf; do run install -o root -g root -m 0644 "$file" "$etc/snippets/"; done
for file in "$kit"/nginx/sites/*.conf; do run install -o root -g root -m 0644 "$file" "$etc/sites/"; done
for port in ${ATM_NGINX_SKIP_IPV6:-}; do
  [[ "$port" =~ ^(80|443)$ ]] || die "ATM_NGINX_SKIP_IPV6 accepts 80 and 443"
  run sed -i "/^[[:space:]]*listen \\[::\\]:${port}[ ;]/d" "$etc"/sites/*.conf
done
for other in web admin api; do
  if [[ "$other" == "$host" ]]; then
    run rm -f "$etc/enabled/$other.conf" "$etc/enabled/$other.pending.conf"
    if [[ "$mode" == live ]]; then
      run ln -sfn "$etc/sites/$other.conf" "$etc/enabled/$other.conf"
    else
      run ln -sfn "$etc/sites/$other.pending.conf" "$etc/enabled/$other.pending.conf"
    fi
  elif [[ ! -e "$etc/enabled/$other.conf" && ! -e "$etc/enabled/$other.pending.conf" ]]; then
    run ln -sfn "$etc/sites/$other.pending.conf" "$etc/enabled/$other.pending.conf"
  fi
done
run ln -sfn "$etc/atm.conf" "$entry"

if [[ "$ATM_APPLY" == 1 ]]; then
  nginx -t 2>"$work/test.txt" || restore "nginx -t failed: $(tail -3 "$work/test.txt")"
  ! grep -qi 'conflicting server name' "$work/test.txt" || restore "conflicting server name warning"
  nginx -T >"$work/after.txt" 2>/dev/null || restore "nginx -T failed"
  "$node" "$here/nginx-defaults.mjs" "$work/before.txt" "$work/after.txt" || restore "the change would affect another site"
fi

if ((reload)); then
  # Graceful reload of the shared Nginx: the one shared-service action in the
  # kit, run only after the checks above. Owner approval: docs/98 section 15.
  workers() { pgrep -P "$(systemctl show nginx.service -p MainPID --value)" | sort; }
  [[ "$ATM_APPLY" == 1 ]] && workers >"$work/workers.txt"
  run systemctl reload nginx.service
  if [[ "$ATM_APPLY" == 1 ]]; then
    # "systemctl reload" succeeds even when Nginx refuses the new files (for
    # example a zone with another key, which nginx -t cannot see) and keeps
    # the old ones. New worker processes are the proof that it accepted them.
    taken=0
    for _ in {1..20}; do
      sleep 0.5
      [[ -z "$(comm -13 "$work/workers.txt" <(workers))" ]] || { taken=1; break; }
    done
    ((taken)) || restore "nginx refused the reload and still runs the previous configuration; see /var/log/nginx/error.log"
  fi
  log "nginx reloaded"
else
  log "files in place and verified; nginx NOT reloaded (add --reload after approval)"
fi
