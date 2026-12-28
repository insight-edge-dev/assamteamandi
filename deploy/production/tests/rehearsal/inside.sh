#!/usr/bin/env bash
# Runs inside the throwaway system started by run.sh, as a systemd service.
# Order follows docs/98 section 15. Never run anywhere else.
set -uo pipefail
[[ -f /etc/atm-rehearsal && "$(cat /run/systemd/container 2>/dev/null)" == systemd-nspawn ]] || { echo "rehearsal system only"; exit 2; }
sha="$(cat /etc/atm-rehearsal)"
pass=0 fail=0 LAST=""
ok() { pass=$((pass + 1)); echo "ok   $1"; }
bad() { fail=$((fail + 1)); echo "FAIL $1"; [[ -n "${2:-}" ]] && tail -60 <<<"$2" | sed 's/^/     | /'; return 0; }
check() { local n="$1"; shift; if LAST="$("$@" 2>&1)"; then ok "$n"; else bad "$n" "$LAST"; fi; }
refuse() { local n="$1" p="$2"; shift 2; if LAST="$("$@" 2>&1)"; then bad "$n (was allowed)" "$LAST"; elif grep -qE "$p" <<<"$LAST"; then ok "$n"; else bad "$n (wrong reason)" "$LAST"; fi; }
is() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1: '$2', expected '$3'"; fi; }
le() { if (($2 <= $3)); then ok "$1 ($2 <= $3)"; else bad "$1: $2 > $3"; fi; }
ge() { if (($2 >= $3)); then ok "$1 ($2 >= $3)"; else bad "$1: $2 < $3"; fi; }
phase() { echo; echo "=== [${SECONDS}s] $*"; }
code() { curl -sk -o /dev/null -m 10 -w '%{http_code}' "$@"; }
settle() { # the deploy preflight refuses above 1.5: wait for the last build's load to fade
  local n
  for ((n = 0; n < 60; n++)); do awk '{exit !($1 < 1.2)}' /proc/loadavg && return; sleep 5; done
}
cg() { cat "/sys/fs/cgroup/$1" 2>/dev/null || echo 0; }
usage() { awk '$1=="usage_usec"{print $2}' "/sys/fs/cgroup/$1/cpu.stat" 2>/dev/null || echo 0; }
oom() { awk '$1=="oom_kill"{print $2}' "/sys/fs/cgroup/$1/memory.events" 2>/dev/null || echo 0; }
pids_of() { for u in "$@"; do systemctl show -p MainPID --value "$u"; done | tr '\n' ' '; }
run_slice=atm.slice/atm-runtime.slice
build_slice=atm.slice/atm-build.slice
apps=(atm-api atm-web atm-admin)

phase "neighbours (stand-ins for the other workloads)"
openssl req -x509 -newkey rsa:2048 -nodes -keyout /etc/ssl/n.key -out /etc/ssl/n.pem -days 2 -subj /CN=neighbour >/dev/null 2>&1
rm -f /etc/nginx/sites-enabled/default
site() { # name ipv6-80 ipv6-443
  cat >"/etc/nginx/sites-enabled/$1" <<N
server { listen 443 ssl; $3 server_name $1.example.org; ssl_certificate /etc/ssl/n.pem; ssl_certificate_key /etc/ssl/n.key; location / { proxy_pass http://127.0.0.1:3001; } }
server { listen 80; $2 server_name $1.example.org; return 301 https://\$host\$request_uri; }
N
}
site aa "" ""
for n in bb cc dd; do site "$n" "listen [::]:80;" "listen [::]:443 ssl;"; done
site ee "listen [::]:80;" "listen [::]:443 ssl ipv6only=on;"
cat >/etc/systemd/system/neighbour-web.service <<'N'
[Service]
ExecStart=/usr/bin/node -e 'require("http").createServer((q,r)=>r.end(process.version)).listen(3001,"127.0.0.1")'
N
mkdir -p /etc/letsencrypt
echo 'ssl_protocols TLSv1.2 TLSv1.3;' >/etc/letsencrypt/options-ssl-nginx.conf
openssl dhparam -dsaparam -out /etc/letsencrypt/ssl-dhparams.pem 2048 >/dev/null 2>&1
systemctl daemon-reload
systemctl start neighbour-web nginx postgresql
systemctl reload nginx
sleep 2
neighbours=(nginx neighbour-web postgresql@16-main)
neighbour_state() {
  for u in "${neighbours[@]}"; do systemctl show -p Id,MainPID,NRestarts,ActiveState "$u"; done
  dpkg-query -W | sha256sum
  sha256sum /usr/bin/node /etc/nginx/nginx.conf /etc/nginx/sites-enabled/{aa,bb,cc,dd,ee} /etc/postgresql/16/main/*.conf
  find /usr/lib/node_modules /usr/bin/corepack /usr/bin/npm -printf '%p %T@ %l\n' | sha256sum
  readlink -f /lib/x86_64-linux-gnu/libpq.so.5
}
neighbours_ok() { # label
  local now; now="$(neighbour_state)"
  if [[ "$now" == "$baseline" ]]; then ok "neighbours unchanged $1"; else bad "neighbours changed $1" "$(diff <(echo "$baseline") <(echo "$now"))"; fi
  is "neighbour site answers $1" "$(code --resolve aa.example.org:443:127.0.0.1 https://aa.example.org/)" 200
  is "neighbour PostgreSQL 16 answers $1" "$(cd / && runuser -u postgres -- psql -p 5432 -XAtc 'select 1' 2>&1)" 1
}
baseline="$(neighbour_state)"
echo "global node $(node -v), nginx $(nginx -v 2>&1 | cut -d/ -f2), systemd $(systemctl --version | head -1), CPUs $(nproc)"

phase "source"
git config --system safe.directory /srv/origin.git
git clone -q --bare /root/atm.bundle /srv/origin.git
git -C /srv/origin.git cat-file -e "$sha^{commit}" || { echo "commit missing"; exit 1; }
sha2="$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.org GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.org git -C /srv/origin.git commit-tree "$sha^{tree}" -p "$sha" -m second)"
git -C /srv/origin.git update-ref refs/heads/second "$sha2"
mkdir /root/atm-kit && git -C /srv/origin.git archive "$sha" | tar -x -C /root/atm-kit
K=/root/atm-kit/deploy/production
export ATM_REPO_URL=/srv/origin.git

phase "server preparation"
owned() { find /opt/atm /etc/atm /etc/nginx/atm /var/lib/atm-postgres /var/backups/atm* /var/www/atm-acme /etc/systemd/system/atm* \( -path /opt/atm/repo/.git -o -path '/opt/atm/runtime/node-v*/*' \) -prune -o -printf '%p %m %u:%g %l\n' 2>/dev/null | sort; }
check "prepare-server dry run" bash $K/scripts/prepare-server.sh
is "dry run created nothing" "$(owned)$(getent passwd atm atmdb)" ""
check "prepare-server --apply" bash $K/scripts/prepare-server.sh --apply
first="$(owned)"
check "prepare-server --apply again" bash $K/scripts/prepare-server.sh --apply
is "second run changed no path, owner or mode" "$(diff <(echo "$first") <(owned))" ""
is "/etc/atm mode" "$(stat -c '%a %U:%G' /etc/atm)" "710 root:atmdb"
check "generate-secrets --apply" bash $K/scripts/generate-secrets.sh --apply
is "/etc/atm mode after generate-secrets" "$(stat -c '%a %U:%G' /etc/atm)" "710 root:atmdb"
secrets_sum="$(cat /etc/atm/*.env /etc/atm/secrets/* | sha256sum)"
refuse "generate-secrets again is refused" "refusing to overwrite" bash $K/scripts/generate-secrets.sh --apply
check "prepare-server after generate-secrets" bash $K/scripts/prepare-server.sh --apply
is "secrets and mode survive the reruns" "$(cat /etc/atm/*.env /etc/atm/secrets/* | sha256sum) $(stat -c %a /etc/atm)" "$secrets_sum 710"
sed -i -e 's/^AUTH_SMTP_HOST=$/AUTH_SMTP_HOST=smtp.provider.invalid/' -e 's/^AUTH_SMTP_USER=$/AUTH_SMTP_USER=synthetic/' \
  -e 's/^AUTH_SMTP_PASSWORD=$/AUTH_SMTP_PASSWORD=synthetic-test-credential/' /etc/atm/api.env
check "check.mjs --permissions" /opt/atm/runtime/node/bin/node $K/check.mjs --stage=infrastructure --permissions

phase "existing suites on Ubuntu 24.04"
check "PostgreSQL packages verified, unpacked, libraries resolve" bash $K/scripts/setup-postgres.sh --apply --fetch-only
# Independent of each other, so they run at the same time. From a copy outside
# /root: the PostgreSQL suite runs kit scripts as atmdb.
S=/srv/atm-suites/deploy/production
mkdir -p /srv/atm-suites && git -C /srv/origin.git archive "$sha" | tar -x -C /srv/atm-suites
pg=/opt/atm/pgsql/current/usr/lib
suite() { # name command...
  local name="$1"
  shift
  (
    TMPDIR=/var/tmp PATH="/opt/atm/runtime/node/bin:$PATH" "$@" >"/root/suite-$name.log" 2>&1
    echo $? >"/root/suite-$name.status"
  ) &
}
suite node node --test $S/check.test.mjs $S/tests/migrations.test.mjs $S/tests/nginx-defaults.test.mjs
suite guards bash $S/tests/scripts.test.sh
suite postgres env ATM_PG_BIN=$pg/postgresql/17/bin ATM_PG_LIB=$pg/x86_64-linux-gnu LD_LIBRARY_PATH=$pg/x86_64-linux-gnu bash $S/tests/postgres.test.sh
suite nginx bash $S/tests/nginx.test.sh
suite shellcheck shellcheck -x -S warning -P $S/scripts $S/scripts/*.sh $S/tests/*.sh $S/tests/rehearsal/*.sh
wait
for name in node guards postgres nginx shellcheck; do
  LAST="$(cat "/root/suite-$name.log")"
  if [[ "$(cat "/root/suite-$name.status")" == 0 ]] && ! grep -q '^FAIL' <<<"$LAST"; then
    ok "suite $name: $(grep -oE '^[0-9]+ passed, [0-9]+ failed|(tests|pass|fail|skipped) [0-9]+$' <<<"$LAST" | tr '\n' ' ')"
  else
    bad "suite $name" "$(grep -A8 -E '^FAIL|^not ok|✖|SC[0-9]+|passed,' <<<"$LAST" | tail -60)"
  fi
done
neighbours_ok "after preparation"

phase "PostgreSQL 17"
check "setup-postgres --apply" bash $K/scripts/setup-postgres.sh --apply
check "setup-postgres --apply again" bash $K/scripts/setup-postgres.sh --apply
is "PostgreSQL is not enabled at boot" "$(systemctl is-enabled atm-postgres)" disabled
is "atm-postgres is active under its sandbox" "$(systemctl is-active atm-postgres)" active
check "prepare-server while atm-postgres holds 5433" bash $K/scripts/prepare-server.sh --apply
as() { runuser -u "$1" -- "${@:2}"; }
check "atmdb reads its configuration" as atmdb cat /etc/atm/postgresql/postgresql.conf
for f in api.env web.env admin.env migrate.env; do refuse "atmdb cannot read $f" "Permission denied" as atmdb cat /etc/atm/$f; done
refuse "atmdb cannot list /etc/atm" "Permission denied" as atmdb ls /etc/atm
for u in atm nobody www-data postgres; do
  refuse "$u cannot reach the PostgreSQL configuration" "Permission denied" as $u cat /etc/atm/postgresql/postgresql.conf
  refuse "$u cannot reach the role passwords" "Permission denied" as $u cat /etc/atm/secrets/db-app.password
done
refuse "atmdb cannot change its configuration" "Permission denied" as atmdb bash -c 'echo x >>/etc/atm/postgresql/postgresql.conf'

phase "Nginx pending hosts"
for f in web-access admin-access api-access robots; do install -m 600 $K/nginx/private/$f.conf.example /etc/nginx/atm/private/$f.conf; done
check "access slots" bash $K/scripts/gate-access.sh init --apply
refuse "slots are never replaced" "refusing to replace" bash $K/scripts/gate-access.sh init --apply
export ATM_KIT=$K
check "api pending --apply --reload" bash $K/scripts/nginx-site.sh api pending --apply --reload
refuse "live is refused without a certificate" "does not exist yet" bash $K/scripts/nginx-site.sh api live --apply
sleep 2 # a graceful reload hands over to the new workers
is "pending host refuses TLS" "$(code --resolve api.assamteamandi.com:443:127.0.0.1 https://api.assamteamandi.com/)" 000
for h in api admin; do mkdir -p /etc/letsencrypt/live/atm-$h; cp /etc/ssl/n.pem /etc/letsencrypt/live/atm-$h/fullchain.pem; cp /etc/ssl/n.key /etc/letsencrypt/live/atm-$h/privkey.pem
  check "$h live --apply --reload" bash $K/scripts/nginx-site.sh $h live --apply --reload; done
neighbours_ok "after the Nginx reloads"
saved="$(find /etc/nginx/atm -type f -o -type l | sort | xargs sha256sum | sha256sum)"
cp -r $K /root/badkit && echo 'broken_directive on;' >>/root/badkit/nginx/snippets/proxy.conf
refuse "a broken ATM file is rejected" "nginx -t failed" env ATM_KIT=/root/badkit bash $K/scripts/nginx-site.sh api live --apply --reload
is "every ATM file is restored after the rejection" "$(find /etc/nginx/atm -type f -o -type l | sort | xargs sha256sum | sha256sum)" "$saved"
check "nginx still valid" nginx -t

phase "empty database"
check "empty backup with proof" /opt/atm/bin/backup.sh --apply --verify --allow-empty --label=manual-empty
refuse "empty backup without --allow-empty" "backup is empty" /opt/atm/bin/backup.sh --apply --verify --label=manual-strict
empty_dump="$(ls -t /var/backups/atm/*manual-empty.dump | head -1)"

phase "first deploy, failing health check (SMTP not reachable)"
export ATM_HEALTH_TIMEOUT=60
sample() { # samples memory and health until the flag file disappears
  local r=0 b=0 a=0 v n=0 miss=0 nmiss=0 anon=0
  while [[ -e /run/sampling ]]; do
    v="$(cg $run_slice/memory.current)"; ((v > r)) && r=$v
    v="$(cg $build_slice/memory.current)"; ((v > b)) && b=$v
    v="$(cg atm.slice/memory.current)"; ((v > a)) && a=$v
    v="$(awk '$1=="anon"{print $2}' /sys/fs/cgroup/$build_slice/memory.stat 2>/dev/null || echo 0)"; ((${v:-0} > anon)) && anon=$v && echo "$anon" >/run/sample.anon
    n=$((n + 1))
    [[ "$(code http://127.0.0.1:4400/v1/health)" == 200 ]] || miss=$((miss + 1))
    [[ "$(code http://127.0.0.1:3001/)" == 200 ]] || nmiss=$((nmiss + 1))
    echo "$r $b $a $n $miss $nmiss" >/run/sample; sleep 1
  done
}
touch /run/sampling; sample & s=$SECONDS
refuse "first deploy fails its health check" "first deploy failed" /opt/atm/bin/deploy.sh "$sha" --apply
rm -f /run/sampling; wait; read -r r b a _ _ _ </run/sample
echo "build took $((SECONDS - s))s; peaks MiB: runtime $((r >> 20)), build $((b >> 20)), all ATM $((a >> 20))"
grep -qE 'genuinely empty database restored' <<<"$LAST" && ok "pre-deploy backup of the empty database was proven" || bad "pre-deploy backup" "$(grep -iE 'backup|error' <<<"$LAST")"
is "no release is current after the failure" "$(readlink /opt/atm/current)" ""
is "ATM services are stopped after the failure" "$(systemctl is-active "${apps[@]}" | sort -u)" inactive
is "real builds completed under the cap (no OOM kill)" "$(oom $build_slice)" 0

phase "retry of the same commit"
settle
check "deploy --allow-email-not-ready" /opt/atm/bin/deploy.sh "$sha" --apply --allow-email-not-ready
grep -q 'reusing existing build' <<<"$LAST" && ok "the finished build was reused" || bad "build reused" "$LAST"
is "current release" "$(basename "$(readlink -f /opt/atm/current)")" "$sha"
check "enable units" systemctl enable atm.target atm-api atm-web atm-admin atm-postgres
systemctl enable --now atm-backup.timer atm-prune.timer 2>/dev/null
is "all services active" "$(systemctl is-active "${apps[@]}" atm-postgres | sort -u)" active
is "API through Nginx" "$(code --resolve api.assamteamandi.com:443:127.0.0.1 https://api.assamteamandi.com/v1/health)" 200
is "marketplace renders" "$(code http://127.0.0.1:3400/)" 200
is "Admin sign-in renders" "$(code http://127.0.0.1:3401/login)" 200

phase "cgroup placement and private Node.js"
for u in "${apps[@]}" atm-postgres; do
  is "$u cgroup" "$(cut -d: -f3 "/proc/$(systemctl show -p MainPID --value $u)/cgroup")" "/$run_slice/$u.service"
done
is "runtime parent slice" "$(systemctl show -p Slice --value atm-runtime.slice)" atm.slice
is "build parent slice" "$(systemctl show -p Slice --value atm-build.slice)" atm.slice
is "atm.slice limits" "$(cg atm.slice/memory.max) $(cg atm.slice/memory.high) $(cg atm.slice/cpu.max) $(cg atm.slice/cpu.weight)" "5368709120 max 150000 100000 50"
is "runtime limits" "$(cg $run_slice/memory.max) $(cg $run_slice/memory.high) $(cg $run_slice/cpu.max) $(cg $run_slice/cpu.weight)" "2684354560 2147483648 150000 100000 100"
wrong="" n=0
while read -r p; do exe="$(readlink "/proc/$p/exe")"; [[ "$exe" == */node ]] || continue; n=$((n + 1)); [[ "$exe" == /opt/atm/runtime/node-v24.11.0/bin/node ]] || wrong+="$exe "; done < <(find /sys/fs/cgroup/$run_slice -name cgroup.procs -exec cat {} +)
is "every ATM Node process uses the private runtime ($n seen)" "$wrong" ""
ge "Node processes seen" "$n" 3
is "atm user gets private node and pnpm" "$(as atm env -i HOME=/opt/atm PATH=/opt/atm/runtime/bin:/opt/atm/runtime/node/bin:/usr/bin:/bin COREPACK_HOME=/opt/atm/runtime/corepack COREPACK_ENABLE_NETWORK=0 bash -c 'cd /opt/atm && node -v && pnpm -v' | tr '\n' ' ')" "v24.11.0 11.9.0 "
is "a neighbour still gets the global Node.js" "$(curl -s http://127.0.0.1:3001/)" v20.20.1
check "atm-prune.service (tsx on the private runtime)" systemctl start atm-prune.service

phase "populated database"
sql() { as atmdb env LD_LIBRARY_PATH=/opt/atm/pgsql/current/usr/lib/x86_64-linux-gnu /opt/atm/pgsql/current/usr/lib/postgresql/17/bin/psql -h /run/atm-postgresql -p 5433 -d atm -XAtq -v ON_ERROR_STOP=1 -c "$1"; }
cd /
tag() { sql "insert into \"KnowledgeTag\" (id, slug, name, \"updatedAt\") values (gen_random_uuid(), '$1', '$1', now())"; }
tag kept
check "nightly backup service with restore check" systemctl start atm-backup.service
dump="$(ls -t /var/backups/atm/*nightly.dump | head -1)"
tag lost
check "restore --apply" env ATM_ALLOW_EMAIL_NOT_READY=1 /opt/atm/bin/restore.sh "$dump" --confirm=RESTORE_ATM_DATABASE --apply
is "restored data" "$(sql "select string_agg(slug, ',') from \"KnowledgeTag\" where slug in ('kept','lost')")" kept
is "services active after restore" "$(systemctl is-active "${apps[@]}" | sort -u)" active
refuse "empty dump cannot replace a live database by default" "backup is empty" /opt/atm/bin/restore.sh "$empty_dump" --confirm=RESTORE_ATM_DATABASE --apply
is "services still active after the refusal" "$(systemctl is-active "${apps[@]}" | sort -u)" active

phase "second deploy: a real build while the services run"
settle
before_apps="$(pids_of "${apps[@]}")" before_pg="$(pids_of atm-postgres)"
touch /run/sampling; sample & s=$SECONDS; u0=$(usage atm.slice)
check "deploy second commit" /opt/atm/bin/deploy.sh "$sha2" --apply --allow-email-not-ready
el=$((SECONDS - s)); u1=$(usage atm.slice)
rm -f /run/sampling; wait; read -r r b a n miss nmiss </run/sample
echo "build memory that cannot be reclaimed peaked at $(($(cat /run/sample.anon) >> 20)) MiB (the rest is file cache)"
echo "took ${el}s; peaks MiB: runtime $((r >> 20)), build $((b >> 20)), all ATM $((a >> 20)); $n probes, API missed $miss, neighbour missed $nmiss"
le "runtime peak within its cap (MiB)" "$((r >> 20))" 2560
le "build peak within its cap (MiB)" "$((b >> 20))" 2560
le "aggregate peak (MiB)" "$((a >> 20))" 5120
le "aggregate CPU over the deploy (% of one CPU)" "$(((u1 - u0) / (el > 0 ? el : 1) / 10000))" 155
is "neighbour never missed a probe" "$nmiss" 0
le "API missed probes (its own restart only)" "$miss" 15
is "no OOM kill in runtime or build" "$(oom $run_slice) $(oom $build_slice)" "0 0"
[[ "$(pids_of "${apps[@]}")" != "$before_apps" ]] && ok "app services were restarted into the new release" || bad "app services not restarted"
is "PostgreSQL kept running through the deploy" "$(pids_of atm-postgres)" "$before_pg"
is "current release after the second deploy" "$(basename "$(readlink -f /opt/atm/current)")" "$sha2"

phase "a build that exceeds its memory cap"
live="$(pids_of "${apps[@]}" atm-postgres)"
eat='b=[]
while True: b.append(bytearray(64<<20))'
hog() { systemd-run --uid=atm --gid=atm --slice=atm-build.slice --wait --pipe --collect --quiet -p MemoryMax=2560M -p OOMScoreAdjust=900 -p RuntimeMaxSec=20 -- "$@"; }
rm -f /run/sample*; touch /run/sampling; sample &
refuse "runaway build is held at MemoryHigh until its time limit" "" hog python3 -c "$eat"
rm -f /run/sampling; wait; read -r _ b _ n miss nmiss </run/sample
le "runaway build stayed within its cap (MiB)" "$((b >> 20))" 2560
is "probes missed meanwhile: API, neighbour (of $n)" "$miss $nmiss" "0 0"
# The hard limit behind it, with the throttle lifted for this test only.
systemctl set-property --runtime atm-build.slice MemoryHigh=infinity
refuse "without the throttle the build is OOM-killed at MemoryMax" "" hog python3 -c "$eat"
systemctl revert atm-build.slice
ge "OOM kill counted in the build slice" "$(oom $build_slice)" 1
is "no OOM kill in the runtime slice" "$(oom $run_slice)" 0
is "ATM services kept running" "$(pids_of "${apps[@]}" atm-postgres)" "$live"

phase "CPU contention: neighbour, services and build all busy"
burn='while :; do :; done'
systemd-run -q --unit=neighbour-burn bash -c "($burn) & $burn"
systemd-run -q --unit=atm-burn-runtime --slice=atm-runtime.slice bash -c "($burn) & $burn"
systemd-run -q --unit=atm-burn-build --slice=atm-build.slice bash -c "($burn) & $burn"
sleep 2
snap() { echo "$(usage system.slice/neighbour-burn.service) $(usage atm.slice) $(usage $run_slice) $(usage $build_slice)"; }
read -r n0 a0 r0 b0 < <(snap); sleep 12; read -r n1 a1 r1 b1 < <(snap)
np=$(((n1 - n0) / 120000)) ap=$(((a1 - a0) / 120000)) rp=$(((r1 - r0) / 120000)) bp=$(((b1 - b0) / 120000))
echo "CPU % of one core: neighbour $np, ATM $ap (runtime $rp, build $bp)"
ge "neighbour gets more than ATM under contention" "$np" "$ap"
ge "neighbour keeps at least a full core" "$np" 100
ge "ATM services get at least three times the build" "$rp" "$((bp * 3))"
is "neighbour site answers under load" "$(code --resolve aa.example.org:443:127.0.0.1 https://aa.example.org/)" 200
systemctl stop neighbour-burn; sleep 1
read -r _ a0 _ b0 < <(snap); sleep 8; read -r _ a1 _ b1 < <(snap)
le "ATM alone stays within 1.5 CPUs (%)" "$(((a1 - a0) / 80000))" 155
systemctl stop atm-burn-runtime atm-burn-build

phase "failed deploy and rollback"
settle
sha3="$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.org GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.org git -C /srv/origin.git commit-tree "$sha^{tree}" -p "$sha2" -m broken)"
git -C /srv/origin.git update-ref refs/heads/broken "$sha3"
cp -al "/opt/atm/releases/$sha2" "/opt/atm/releases/$sha3" # a finished build with a broken API
main="/opt/atm/releases/$sha3/apps/api/dist/src/main.js"
rm "$main"; echo 'process.exit(1)' >"$main"; chown atm:atm "$main"
export ATM_HEALTH_TIMEOUT=30
refuse "broken release is rolled back automatically" "is serving again" /opt/atm/bin/deploy.sh "$sha3" --apply --allow-email-not-ready
grep -q '"result":"rolled-back"' /opt/atm/deployments.log && ok "the rollback is recorded" || bad "rollback record" "$(tail -3 /opt/atm/deployments.log)"
is "previous release is current" "$(basename "$(readlink -f /opt/atm/current)")" "$sha2"
is "services active after the automatic rollback" "$(systemctl is-active "${apps[@]}" | sort -u)" active
export ATM_HEALTH_TIMEOUT=60
check "manual rollback" env ATM_ALLOW_EMAIL_NOT_READY=1 /opt/atm/bin/rollback.sh "$sha" --apply
is "rolled back to the first release" "$(basename "$(readlink -f /opt/atm/current)")" "$sha"
refuse "a non-ATM unit is still refused by the installed kit" "non-ATM unit" bash -c '. /opt/atm/bin/lib.sh; atm_systemctl restart nginx.service'
check "status.sh" /opt/atm/bin/status.sh
neighbours_ok "after deploys, load and rollback"

phase "removal"
check "remove-atm dry run" /opt/atm/bin/remove-atm.sh --confirm=REMOVE_ATM
is "dry run removed nothing" "$(systemctl is-active atm-api)" active
check "remove-atm --apply --reload-nginx" /opt/atm/bin/remove-atm.sh --confirm=REMOVE_ATM --apply --reload-nginx
is "no ATM unit files left" "$(find /etc/systemd/system -name 'atm*' | wc -l)" 0
is "no ATM process left" "$(pgrep -u atm,atmdb -c)" 0
is "ATM paths gone" "$(ls -d /opt/atm /etc/atm /etc/nginx/atm /var/www/atm-acme /etc/nginx/sites-enabled/zz-assamteamandi.conf 2>/dev/null)" ""
is "ATM ports free" "$(ss -Hltn '( sport = :3400 or sport = :3401 or sport = :4400 or sport = :5433 )')" ""
[[ -s "$dump" && -d /var/lib/atm-postgres/17/data ]] && ok "database files and backups kept" || bad "data missing after removal"
sleep 1
neighbours_ok "after removal"
is "no unit failed" "$(systemctl --failed --no-legend | awk '{print $2}' | grep -vE '^(rehearsal|run-)' | tr '\n' ' ')" ""

echo; echo "$pass passed, $fail failed in ${SECONDS}s"
if ((fail == 0)); then echo "REHEARSAL PASSED"; else echo "REHEARSAL FAILED"; exit 1; fi
