#!/usr/bin/env bash
# Runs every local validation of the production kit inside a THROWAWAY
# container (never on a server). From the repository root on the workstation:
#
#   docker run --rm -v "$PWD:/work:ro" -w /work postgres:17.7-alpine \
#     sh -c 'apk add --no-cache bash >/dev/null && bash deploy/production/tests/run-in-container.sh'
#
# The image already carries PostgreSQL 17. Every package added here (bash,
# nginx, the shell linter, node, util-linux, openssl) lives only in the container.
set -uo pipefail
[[ -f /.dockerenv ]] || { echo "container only"; exit 2; }
cd "$(dirname "${BASH_SOURCE[0]}")/../../.." || exit 1
kit=deploy/production
apk add --no-cache nginx shellcheck nodejs util-linux-misc runuser openssl coreutils findutils gawk \
  iproute2 procps shadow >/dev/null 2>&1 || apk add --no-cache nginx shellcheck nodejs util-linux openssl \
  coreutils findutils gawk iproute2 procps shadow >/dev/null
id atmdb >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin atmdb
id atm >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin atm
results=()
step() { # name command...
  local name="$1"
  shift
  echo "=== $name"
  if "$@"; then results+=("PASS  $name"); else results+=("FAIL  $name"); fi
}

echo "node $(node --version), nginx $(nginx -v 2>&1 | cut -d/ -f2), shellcheck $(shellcheck --version | sed -n 's/^version: //p'), $("/usr/local/bin/postgres" --version)"

step "bash -n (syntax)" bash -c "for f in $kit/scripts/*.sh $kit/tests/*.sh; do bash -n \"\$f\" || exit 1; done"
step "shellcheck" shellcheck -x -S warning -P "$kit/scripts" $kit/scripts/*.sh $kit/tests/*.sh
step "node tests (check, migrations, nginx comparator)" node --test $kit/check.test.mjs $kit/tests/*.test.mjs

# ---- Nginx: the real binary parses every site variant next to neighbour sites.
nginx_suite() {
  local root=/tmp/nginx-test
  rm -rf "$root" && mkdir -p "$root"/{atm/enabled,atm/private,le/live,conf.d}
  cp "$kit/nginx/atm.conf" "$root/atm/atm.conf"
  cp -r "$kit/nginx/snippets" "$kit/nginx/sites" "$root/atm/"
  for f in "$kit"/nginx/private/*.example; do cp "$f" "$root/atm/private/$(basename "$f" .example)"; done
  sed -i 's#"<INGRESS_EDGE_KEY>"#"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="#' "$root/atm/private/edge-key.conf"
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
      echo "pid $root/nginx.pid; error_log stderr; events {}"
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
  printf 'allow 127.0.0.1;\nallow ::1;\ndeny all;\n' >"$root/atm/private/gate.conf"
  printf 'deny all;\n' >"$root/atm/private/admin-gate.conf"
  nginx -c "$root/nginx.conf" || { echo "nginx failed to start"; return 1; }
  sleep 1
  local code
  code="$(curl -sk -o /dev/null -w '%{http_code}' --resolve api.assamteamandi.com:8443:127.0.0.1 https://api.assamteamandi.com:8443/v1/health)"
  [[ "$code" == 502 ]] && echo "api: allowlisted client reaches the (absent) upstream: 502" || { echo "api probe: $code"; status=1; }
  code="$(curl -sk -o /dev/null -w '%{http_code}' --resolve admin.assamteamandi.com:8443:127.0.0.1 https://admin.assamteamandi.com:8443/)"
  [[ "$code" == 403 ]] && echo "admin: not on the admin allowlist: 403" || { echo "admin probe: $code"; status=1; }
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
apk add --no-cache curl >/dev/null 2>&1
step "nginx (parse, neighbour impact, live probes)" nginx_suite
step "shell dry-run and guard tests" bash "$kit/tests/scripts.test.sh"
step "PostgreSQL 17 roles, migrations, backup and restore" bash "$kit/tests/postgres.test.sh"

echo
printf '%s\n' "${results[@]}"
! printf '%s\n' "${results[@]}" | grep -q '^FAIL'
