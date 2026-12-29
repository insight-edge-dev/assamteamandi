#!/usr/bin/env bash
# A running Nginx must accept the new files on reload, which "nginx -t" cannot
# prove: a zone that keeps its name but changes its key is refused only then.
# Usage: nginx-reload.test.sh <nginx dir now in production> [new nginx dir]
# Throwaway container only.
set -euo pipefail
[[ -f /.dockerenv || -f /etc/atm-rehearsal ]] || { echo "throwaway container only"; exit 2; }
kit="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
old="$1" new="${2:-$kit/nginx}" root=/tmp/atm-reload
rm -rf "$root" && mkdir -p "$root"/{private,le/live,prefix/etc/nginx,atm}
for host in web admin api; do
  mkdir -p "$root/le/live/atm-$host"
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$host.test" \
    -keyout "$root/le/live/atm-$host/privkey.pem" -out "$root/le/live/atm-$host/fullchain.pem" 2>/dev/null
done
echo 'ssl_protocols TLSv1.2 TLSv1.3;' >"$root/le/options-ssl-nginx.conf"
openssl dhparam -dsaparam -out "$root/le/ssl-dhparams.pem" 2048 2>/dev/null
put() { # nginx dir
  rm -rf "$root/atm/sites" "$root/atm/snippets" "$root/atm/enabled"
  mkdir -p "$root"/atm/{private,enabled}
  cp "$1/atm.conf" "$root/atm/" && cp -r "$1/snippets" "$1/sites" "$root/atm/"
  if [[ ! -e "$root/atm/private/gate-map.conf" ]]; then
    for f in "$1"/private/*.example; do cp "$f" "$root/atm/private/$(basename "$f" .example)"; done
    ln -sfn "$root/atm" "$root/prefix/etc/nginx/atm"
    ATM_PREFIX="$root/prefix" bash "$kit/scripts/gate-access.sh" init --apply >/dev/null
  fi
  grep -rl '/etc/nginx/atm\|/etc/letsencrypt' "$root/atm" | xargs sed -i -e "s#/etc/nginx/atm#$root/atm#g" -e "s#/etc/letsencrypt#$root/le#g"
  sed -i "/listen \[::\]/d; s#listen 80;#listen 8080;#; s#listen 443 ssl;#listen 8443 ssl;#" "$root"/atm/sites/*.conf
  for host in web admin api; do ln -s "$root/atm/sites/$host.conf" "$root/atm/enabled/$host.conf"; done
}
echo "user www-data; pid $root/nginx.pid; error_log $root/error.log; events {} http { access_log off; include $root/atm/atm.conf; }" >"$root/nginx.conf"
workers() { pgrep -P "$(cat "$root/nginx.pid")" | sort; }
put "$old" && nginx -c "$root/nginx.conf"
trap 'nginx -c "$root/nginx.conf" -s stop' EXIT
sleep 1
step() { # label, nginx dir
  workers >"$root/workers.txt"
  put "$2" && nginx -t -q -c "$root/nginx.conf" && nginx -c "$root/nginx.conf" -s reload
  sleep 2
  if [[ -n "$(comm -13 "$root/workers.txt" <(workers))" ]] && ! grep -q emerg "$root/error.log"; then
    echo "$1: accepted"
  else
    echo "FAILED $1: $(grep emerg "$root/error.log" | tail -1)"; exit 1
  fi
}
step "reload to the new files" "$new"
step "reload back (rollback)" "$old"
