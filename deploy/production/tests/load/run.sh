#!/usr/bin/env bash
# Load test of the Marketplace edge limits with the real Nginx, in a throwaway
# container only. Usage: run.sh <label> <nginx dir> <scenario>...
# Compare two versions by passing another checkout's deploy/production/nginx.
set -euo pipefail
[[ -f /.dockerenv || -f /etc/atm-rehearsal ]] || { echo "throwaway container only"; exit 2; }
label="$1" src="$2"; shift 2
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
kit="$here/../.."
root=/tmp/atm-load
visit='"pages":3,"arriveWithin":4,"think":[3,6]'
declare -A plans=(
  [users25]="{\"shared\":{\"from\":\"127.0.0.2\",\"users\":25,$visit}}"
  [users50]="{\"shared\":{\"from\":\"127.0.0.2\",\"users\":50,$visit}}"
  # One address floods pages; people on another address must not notice.
  [flood]="{\"attacker\":{\"from\":\"127.0.0.9\",\"attack\":{\"seconds\":12,\"connections\":100,\"path\":\"/\"}},\"visitors\":{\"from\":\"127.0.0.3\",\"users\":10,$visit}}"
  # The same with a forged prefetch header.
  [forged]="{\"attacker\":{\"from\":\"127.0.0.9\",\"attack\":{\"seconds\":12,\"connections\":100,\"path\":\"/\",\"headers\":{\"next-router-prefetch\":\"1\"}}},\"visitors\":{\"from\":\"127.0.0.3\",\"users\":10,$visit}}"
)
rm -rf "$root" && mkdir -p "$root"/{atm/enabled,atm/private,le/live/atm-web,prefix/etc/nginx}
cp "$src/atm.conf" "$root/atm/" && cp -r "$src/snippets" "$src/sites" "$root/atm/"
for f in "$src"/private/*.example; do cp "$f" "$root/atm/private/$(basename "$f" .example)"; done
sed -i 's#"<INGRESS_EDGE_KEY>"#"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="#' "$root/atm/private/edge-key.conf"
ln -s "$root/atm" "$root/prefix/etc/nginx/atm"
gate() { ATM_PREFIX="$root/prefix" bash "$kit/scripts/gate-access.sh" "$@" --apply >/dev/null; }
gate init && gate grant web 1
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=web.test" \
  -keyout "$root/le/live/atm-web/privkey.pem" -out "$root/le/live/atm-web/fullchain.pem" 2>/dev/null
cat >"$root/le/options-ssl-nginx.conf" <<'EOF'
ssl_session_cache shared:le_nginx_SSL:10m;
ssl_protocols TLSv1.2 TLSv1.3;
EOF
openssl dhparam -dsaparam -out "$root/le/ssl-dhparams.pem" 2048 2>/dev/null
grep -rl '/etc/nginx/atm\|/etc/letsencrypt' "$root/atm" | xargs sed -i -e "s#/etc/nginx/atm#$root/atm#g" -e "s#/etc/letsencrypt/live#$root/le/live#g" -e "s#/etc/letsencrypt#$root/le#g"
sed -i "/listen \[::\]/d; s#listen 80;#listen 8080;#; s#listen 443 ssl;#listen 8443 ssl;#" "$root/atm/sites/web.conf"
ln -s "$root/atm/sites/web.conf" "$root/atm/enabled/web.conf"
# Two workers, 768 connections each: the packaged defaults on a 2-core server.
cat >"$root/nginx.conf" <<EOF
user www-data; worker_processes 2; pid $root/nginx.pid; error_log $root/error.log;
events { worker_connections 768; }
http { access_log off; include $root/atm/atm.conf; }
EOF
node "$here/upstream.mjs" & upstream=$!
nginx -c "$root/nginx.conf"
trap 'nginx -c "$root/nginx.conf" -s stop; kill $upstream' EXIT
sleep 1
password="$(sed -n 's/^password: //p' "$root/prefix/etc/atm/access/web-1.txt")"
GATE_COOKIE="$(curl -sk -D - -o /dev/null -u "slot1:$password" --resolve assamteamandi.com:8443:127.0.0.1 https://assamteamandi.com:8443/__atm/access | sed -n 's/^Set-Cookie: \([^;]*\);.*/\1/p')"
export GATE_COOKIE
for name in "$@"; do
  echo "[$label] $name"
  node "$here/users.mjs" "${plans[$name]}"
  grep -ho 'limiting [a-z]* by zone "[a-z_]*"\|limiting [a-z]*, excess[^,]*zone "[a-z_]*"' "$root/error.log" 2>/dev/null | sed 's/excess: [0-9.]* by //' | sort | uniq -c || true
  : >"$root/error.log"
  cat /var/log/nginx/atm-web.error.log 2>/dev/null | grep -o 'limiting .*zone "[a-z_]*"' | sed 's/excess: [0-9.]* by //' | sort | uniq -c || true
  : >/var/log/nginx/atm-web.error.log
  sleep 8 # let every budget refill
done
