#!/usr/bin/env bash
# Real Nginx test of every ATM site variant next to neighbour sites: parse,
# neighbour impact and live probes on 8080/8443, in its own directory under
# /tmp. Throwaway container only (run-in-container.sh or rehearsal/run.sh).
set -uo pipefail
[[ -f /.dockerenv || -f /etc/atm-rehearsal ]] || { echo "throwaway container only"; exit 2; }
cd "$(dirname "${BASH_SOURCE[0]}")/../../.." || exit 1
kit=deploy/production

# ---- Nginx: the real binary parses every site variant next to neighbour sites.
nginx_suite() {
  local root=/tmp/nginx-test
  rm -rf "$root" && mkdir -p "$root"/{atm/enabled,atm/private,le/live,conf.d}
  cp "$kit/nginx/atm.conf" "$root/atm/atm.conf"
  cp -r "$kit/nginx/snippets" "$kit/nginx/sites" "$root/atm/"
  for f in "$kit"/nginx/private/*.example; do cp "$f" "$root/atm/private/$(basename "$f" .example)"; done
  sed -i 's#"<INGRESS_EDGE_KEY>"#"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="#' "$root/atm/private/edge-key.conf"
  mkdir -p "$root/prefix/etc/nginx" && ln -s "$root/atm" "$root/prefix/etc/nginx/atm"
  gate() { ATM_PREFIX="$root/prefix" bash "$kit/scripts/gate-access.sh" "$@" --apply >/dev/null 2>&1; }
  gate init || { echo "gate-access init failed"; return 1; }
  for host in web admin api; do
    mkdir -p "$root/le/live/atm-$host"
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$host.test" \
      -keyout "$root/le/live/atm-$host/privkey.pem" -out "$root/le/live/atm-$host/fullchain.pem" >/dev/null 2>&1
  done
  cp "$root/le/live/atm-api/fullchain.pem" "$root/neighbour.pem"
  cp "$root/le/live/atm-api/privkey.pem" "$root/neighbour.key"
  cat >"$root/le/options-ssl-nginx.conf" <<'EOF'
ssl_session_cache shared:le_nginx_SSL:10m;
ssl_session_timeout 1440m;
ssl_session_tickets off;
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers off;
EOF
  openssl dhparam -dsaparam -out "$root/le/ssl-dhparams.pem" 2048 >/dev/null 2>&1
  # Neighbour sites shaped like a certbot-managed host (no default_server).
  cat >"$root/conf.d/neighbours.conf" <<EOF
server { listen 443 ssl; server_name first.example.org; ssl_certificate $root/neighbour.pem; ssl_certificate_key $root/neighbour.key; include $root/le/options-ssl-nginx.conf; return 200; }
server { listen 80; server_name first.example.org; return 301 https://\$host\$request_uri; }
server { listen 443 ssl; listen [::]:443 ssl ipv6only=on; server_name second.example.org; ssl_certificate $root/neighbour.pem; ssl_certificate_key $root/neighbour.key; return 200; }
server { listen 80; listen [::]:80; server_name second.example.org; return 404; }
EOF
  # Point the ATM files at the sandbox paths (content otherwise unchanged).
  grep -rl '/etc/nginx/atm\|/etc/letsencrypt' "$root/atm" | xargs sed -i -e "s#/etc/nginx/atm#$root/atm#g" -e "s#/etc/letsencrypt/live#$root/le/live#g" -e "s#/etc/letsencrypt#$root/le#g"
  write_main() { # include-atm(0|1)
    {
      echo "user www-data; pid $root/nginx.pid; error_log stderr; events {}" # as on the server: workers read the password files
      echo "http { access_log off; include $root/conf.d/*.conf;"
      [[ "$1" == 1 ]] && echo "include $root/atm/atm.conf;"
      echo "}"
    } >"$root/nginx.conf"
  }
  write_main 0
  nginx -T -c "$root/nginx.conf" >"$root/before.txt" 2>/dev/null || { echo "baseline nginx -T failed"; return 1; }
  local status=0 combo
  for combo in "web.pending admin.pending api.pending" "web.pending admin api" "web admin api"; do
    rm -f "$root"/atm/enabled/*
    for site in $combo; do ln -s "$root/atm/sites/$site.conf" "$root/atm/enabled/$site.conf"; done
    write_main 1
    if nginx -t -c "$root/nginx.conf" 2>"$root/t.txt" && ! grep -qi 'conflicting server name\|warn' "$root/t.txt"; then
      echo "nginx -t ok: $combo"
    else
      echo "nginx -t FAILED: $combo"; cat "$root/t.txt"; status=1
    fi
    nginx -T -c "$root/nginx.conf" >"$root/after.txt" 2>/dev/null
    if node "$kit/scripts/nginx-defaults.mjs" "$root/before.txt" "$root/after.txt" >"$root/cmp.json" &&
      grep -q '"atmServers": [1-9]' "$root/cmp.json" && grep -q '"atmServersBefore": 0' "$root/cmp.json"; then
      echo "no impact on neighbour sites: $combo ($(grep -o '"atmServers": [0-9]*' "$root/cmp.json") compared)"
    else
      echo "neighbour impact: $combo"; cat "$root/cmp.json"; status=1
    fi
  done
  # A host without any IPv6 :80 site: the default sites would add a socket,
  # which the comparator must catch; ATM_NGINX_SKIP_IPV6=80 (same sed as
  # nginx-site.sh) must then leave every socket and neighbour unchanged.
  cp "$root/conf.d/neighbours.conf" "$root/neighbours.saved"
  sed -i 's#listen 80; listen \[::\]:80;#listen 80;#' "$root/conf.d/neighbours.conf"
  write_main 0
  nginx -T -c "$root/nginx.conf" >"$root/before-v4.txt" 2>/dev/null
  write_main 1
  nginx -T -c "$root/nginx.conf" >"$root/after-v4.txt" 2>/dev/null
  if node "$kit/scripts/nginx-defaults.mjs" "$root/before-v4.txt" "$root/after-v4.txt" >"$root/cmp.json"; then
    echo "missed the new [::]:80 socket"; status=1
  else
    grep -q 'new listen socket \[::\]:80' "$root/cmp.json" && echo "new [::]:80 socket detected" || { cat "$root/cmp.json"; status=1; }
  fi
  sed -i "/^[[:space:]]*listen \\[::\\]:80[ ;]/d" "$root"/atm/sites/*.conf
  nginx -t -c "$root/nginx.conf" 2>/dev/null || status=1
  nginx -T -c "$root/nginx.conf" >"$root/after-v4.txt" 2>/dev/null
  if node "$kit/scripts/nginx-defaults.mjs" "$root/before-v4.txt" "$root/after-v4.txt" >"$root/cmp.json"; then
    echo "with ATM_NGINX_SKIP_IPV6=80: no impact on neighbour sites"
  else
    cat "$root/cmp.json"; status=1
  fi
  cp "$root/neighbours.saved" "$root/conf.d/neighbours.conf"
  # Live behaviour of the edge: start nginx and probe it.
  sed -i "s#listen 80;#listen 8080;#; s#listen \[::\]:80;#listen [::]:8080;#; s#listen 443 ssl;#listen 8443 ssl;#; s#listen \[::\]:443 ssl#listen [::]:8443 ssl#" "$root"/atm/sites/*.conf "$root/conf.d/neighbours.conf"
  nginx -c "$root/nginx.conf" || { echo "nginx failed to start"; return 1; }
  sleep 1
  local code
  # Upstreams are absent, so 502 means "let through" and 403 "stopped here".
  expect() { if [[ "$2" == "$3" ]]; then echo "$1: $2"; else echo "FAILED $1: got $2, expected $3"; status=1; fi; }
  probe() { local h="$1" p="$2"; shift 2; curl -sk -o /dev/null -w '%{http_code}' --path-as-is --resolve "$h:8443:127.0.0.1" "$@" "https://$h:8443$p"; }
  local h name password cookie api=api.assamteamandi.com media=/v1/media/11111111-1111-4111-8111-111111111111
  expect "api pre-launch: health, media, contact options" "$(probe $api /v1/health)$(probe $api $media)$(probe $api /v1/companies/a-b/contact-options)" 502502502
  expect "api pre-launch: sign-in, admin, readiness, traversal, writes" \
    "$(probe $api /v1/auth/login)$(probe $api /v1/admin/me)$(probe $api /v1/health/ready)$(probe $api /v1/media/../admin/me)$(probe $api $media -X POST)" 403403403403403
  for h in web admin; do
    name=assamteamandi.com
    [[ "$h" == admin ]] && name=admin.assamteamandi.com
    expect "$h without a cookie, forged cookie" "$(probe $name /)$(probe $name / -b '__Host-atm_gate=1')" 403403
    expect "$h password page without a password" "$(probe $name /__atm/access)" 401
    gate grant $h 1 || { echo "FAILED grant"; status=1; }
    password="$(sed -n 's/^password: //p' "$root/prefix/etc/atm/access/$h-1.txt")"
    expect "$h wrong and right password" "$(probe $name /__atm/access -u slot1:wrong)$(probe $name /__atm/access -u "slot1:$password")" 401302
    cookie="$(curl -sk -D - -o /dev/null -u "slot1:$password" --resolve "$name:8443:127.0.0.1" "https://$name:8443/__atm/access" | sed -n 's/^Set-Cookie: \([^;]*\); Path=\/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax.*/\1/p')"
    expect "$h with the cookie" "$(probe $name / -b "$cookie")" 502
    find "$root/atm/gate/on" -name "$h-1.*" -delete && touch "$root/atm/gate/on/$h-1.2020-01-01"
    expect "$h after the slot expired (server side)" "$(probe $name / -b "$cookie")" 403
    gate renew $h 1 --days=1 && expect "$h after renewal" "$(probe $name / -b "$cookie")" 502
    gate revoke $h 1 && expect "$h after revocation: cookie, password" "$(probe $name / -b "$cookie")$(probe $name /__atm/access -u "slot1:$password")" 403401
    gate grant $h 1 && { echo "FAILED: a used slot was given again"; status=1; }
    gate renew $h 1 && { echo "FAILED: a revoked slot was reopened"; status=1; }
    gate grant $h 2 && expect "$h: another slot does not revive the old cookie" "$(probe $name / -b "$cookie")" 403
  done
  # Pictures sit behind the same gate, and an error or gate page is not kept.
  name=assamteamandi.com
  cache() { probe $name "$1" -D - "${@:2}" | tr -d '\r' | sed -n 's/^Cache-Control: //p'; }
  expect "pictures without a cookie" "$(probe $name /images/a.webp)$(probe $name /brand/a.svg)$(probe $name "/_next/image?url=a")" 403403403
  expect "a refused picture is not cached" "$(cache /images/a.webp)" no-store
  password="$(sed -n 's/^password: //p' "$root/prefix/etc/atm/access/web-2.txt")"
  cookie="$(curl -sk -D - -o /dev/null -u "slot2:$password" --resolve "$name:8443:127.0.0.1" "https://$name:8443/__atm/access" | sed -n 's/^Set-Cookie: \([^;]*\);.*/\1/p')"
  expect "a picture error is not cached" "$(probe $name /images/a.webp -b "$cookie")$(cache /images/a.webp -b "$cookie")" 502no-store
  expect "password guessing is limited" "$(for _ in {1..60}; do probe admin.assamteamandi.com /__atm/access -u slot2:guess; echo; done | grep -c 429 | awk '{print ($1 > 10)}')" 1
  code="$(curl -sk -o /dev/null -w '%{http_code}' --resolve www.assamteamandi.com:8443:127.0.0.1 https://www.assamteamandi.com:8443/x)"
  [[ "$code" == 301 ]] && echo "www redirects to the apex: 301" || { echo "www probe: $code"; status=1; }
  code="$(curl -s -o /dev/null -w '%{http_code}' --resolve api.assamteamandi.com:8080:127.0.0.1 http://api.assamteamandi.com:8080/.well-known/acme-challenge/missing)"
  [[ "$code" == 404 ]] && echo "ACME path served from the webroot: 404 for a missing token" || { echo "acme probe: $code"; status=1; }
  rm -f "$root"/atm/enabled/* && ln -s "$root/atm/sites/api.pending.conf" "$root/atm/enabled/api.pending.conf"
  sed -i "s#listen 80;#listen 8080;#; s#listen \[::\]:80;#listen [::]:8080;#; s#listen 443 ssl;#listen 8443 ssl;#; s#listen \[::\]:443 ssl#listen [::]:8443 ssl#" "$root/atm/sites/api.pending.conf"
  nginx -c "$root/nginx.conf" -s reload && sleep 1
  if curl -sk -o /dev/null --resolve api.assamteamandi.com:8443:127.0.0.1 https://api.assamteamandi.com:8443/ 2>/dev/null; then
    echo "pending site completed a TLS handshake"; status=1
  else
    echo "pending site refuses the TLS handshake (no fallthrough to another certificate)"
  fi
  code="$(curl -sk -o /dev/null -w '%{http_code}' --resolve first.example.org:8443:127.0.0.1 https://first.example.org:8443/)"
  [[ "$code" == 200 ]] && echo "neighbour site still served: 200" || { echo "neighbour probe: $code"; status=1; }
  nginx -c "$root/nginx.conf" -s stop
  return $status
}
nginx_suite
