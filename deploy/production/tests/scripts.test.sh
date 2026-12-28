#!/usr/bin/env bash
# Dry-run and guard tests for the production shell scripts. Linux only.
# Runs entirely inside a sandbox root (ATM_PREFIX) with PATH shims for
# systemctl, systemd-run, runuser, git, ss, ps and curl: nothing on the host
# is changed, no service is touched and no network is used.
#
#   bash deploy/production/tests/scripts.test.sh
set -uo pipefail
kit="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
scripts="$kit/scripts"
pass=0
fail=0
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

ok() { pass=$((pass + 1)); printf 'ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf 'FAIL %s\n' "$1"; [[ -n "${2:-}" ]] && sed 's/^/     | /' <<<"$2" | tail -15; }
expect_success() { local name="$1"; shift; local out; if out="$("$@" 2>&1)"; then ok "$name"; else bad "$name" "$out"; fi; LAST="$out"; }
expect_failure() { local name="$1" pattern="$2"; shift 2; local out; if out="$("$@" 2>&1)"; then bad "$name (unexpectedly succeeded)" "$out"; elif grep -qE "$pattern" <<<"$out"; then ok "$name"; else bad "$name (wrong reason)" "$out"; fi; LAST="$out"; }

# ---------- shims ----------
mkdir -p "$T/shims"
export CALLS="$T/calls.log" APPLIED="$T/applied.txt"
: >"$CALLS"
for tool in systemctl systemd-run git; do
  cat >"$T/shims/$tool" <<EOF
#!/usr/bin/env bash
echo "$tool \$*" >>"\$CALLS"
exit 0
EOF
done
cat >"$T/shims/runuser" <<'EOF'
#!/usr/bin/env bash
echo "runuser $*" >>"$CALLS"
if [[ "$*" == *psql*_prisma_migrations* ]]; then cat "$APPLIED"; fi
exit 0
EOF
cat >"$T/shims/ss" <<'EOF'
#!/usr/bin/env bash
[[ -n "${SHIM_SS:-}" && "$*" == *"${SHIM_SS_PORT:-none}"* ]] && echo "$SHIM_SS"
exit 0
EOF
cat >"$T/shims/ps" <<'EOF'
#!/usr/bin/env bash
echo "${SHIM_PS_UNIT:-}"
EOF
cat >"$T/shims/curl" <<'EOF'
#!/usr/bin/env bash
echo "curl $*" >>"$CALLS"
if [[ "$*" == *health/ready* ]]; then echo '{"status":"ready","checks":{"database":"ok","email":"ok"}}'; else printf 200; fi
EOF
chmod +x "$T/shims"/*
export PATH="$T/shims:$PATH"

# ---------- sandbox root ----------
export ATM_TEST=1 ATM_PREFIX="$T/root"
mkdir -p "$ATM_PREFIX"/{opt/atm/{releases,bin,runtime/node/bin,repo},etc/atm,var/backups/atm,etc/systemd/system}
ln -s "$(command -v node)" "$ATM_PREFIX/opt/atm/runtime/node/bin/node"
printf 'MemTotal: 8130000 kB\nMemAvailable: 6400000 kB\n' >"$T/meminfo"
printf '0.20 0.15 0.10 1/300 12345\n' >"$T/loadavg"
export ATM_MEMINFO="$T/meminfo" ATM_LOADAVG="$T/loadavg" ATM_MIN_DISK_KB=1

old=1111111111111111111111111111111111111111
new=2222222222222222222222222222222222222222
fake_release() { # sha migration-names...
  local dir="$ATM_PREFIX/opt/atm/releases/$1"
  shift
  mkdir -p "$dir/apps/api/prisma/migrations" "$dir/deploy/production"
  touch "$dir/.atm-build-complete" "$dir/deploy/production/check.mjs"
  local name
  for name in "$@"; do
    mkdir -p "$dir/apps/api/prisma/migrations/$name"
    cp "$T/sql/$name.sql" "$dir/apps/api/prisma/migrations/$name/migration.sql"
  done
}
mkdir -p "$T/sql"
echo 'CREATE TABLE "A" (id int);' >"$T/sql/1_base.sql"
echo 'ALTER TABLE "A" ADD COLUMN note text;' >"$T/sql/2_additive.sql"
echo "ALTER TYPE \"S\" ADD VALUE 'X';" >"$T/sql/3_conditional.sql"
echo 'ALTER TABLE "A" DROP COLUMN note;' >"$T/sql/4_breaking.sql"
fake_release "$old" 1_base
ln -s "$ATM_PREFIX/opt/atm/releases/$old" "$ATM_PREFIX/opt/atm/current"
snapshot() { (cd "$ATM_PREFIX" && find . -printf '%p %s %m\n' | sort); }

# ---------- lib guards ----------
# shellcheck source=../scripts/lib.sh
expect_failure "atm_systemctl refuses a non-ATM unit" "non-ATM unit" bash -c ". '$scripts/lib.sh'; atm_systemctl restart nginx.service"
expect_failure "atm_systemctl refuses PM2-style units" "non-ATM unit" bash -c ". '$scripts/lib.sh'; atm_systemctl stop pm2-root.service"
expect_failure "atm_systemctl refuses daemon-wide verbs" "not permitted" bash -c ". '$scripts/lib.sh'; atm_systemctl isolate atm.target"
expect_success "atm_systemctl allows ATM units" bash -c ". '$scripts/lib.sh'; atm_systemctl restart atm-api.service atm-web.service"
for unit in atm.slice atm-runtime.slice atm-build.slice; do
  expect_success "atm_systemctl allows $unit" bash -c ". '$scripts/lib.sh'; atm_systemctl status $unit"
done
for unit in system.slice user.slice machine.slice -.slice atm-other.slice atm-build-x.slice atmx.slice xatm-build.slice \
  postgresql@16-main.service mariadb.service php8.3-fpm.service ssh.service example-atm-api.service multi-user.target atm-api.socket; do
  : >"$CALLS"
  expect_failure "allowlist rejects $unit" "non-ATM unit" bash -c ". '$scripts/lib.sh'; atm_unit_allowed '$unit' || die 'non-ATM unit'"
done
: >"$CALLS"
expect_failure "one foreign unit rejects the whole call" "non-ATM unit" bash -c ". '$scripts/lib.sh'; atm_systemctl restart atm-api.service nginx.service"
[[ ! -s "$CALLS" ]] && ok "a rejected call never reaches systemctl" || bad "a rejected call reached systemctl" "$(cat "$CALLS")"
expect_success "every unit in the kit passes the allowlist" bash -c ". '$scripts/lib.sh'; for u in '$kit'/systemd/*; do atm_unit_allowed \"\$(basename \"\$u\")\" || die \"\$u\"; done"

# ---------- slices ----------
slices="$(grep -h '^Slice=' "$kit"/systemd/*.service | sort -u)"
[[ "$slices" == "Slice=atm-runtime.slice" ]] && ok "every service runs in atm-runtime.slice" || bad "service slices" "$slices"
grep -q -- '--slice=atm-build.slice' "$scripts/deploy.sh" && ! grep -qE -- '--slice=atm(-runtime)?\.slice' "$scripts/deploy.sh" && ok "builds run in atm-build.slice only" || bad "build slice"
mib() { local v; v="$(sed -n "s/^MemoryMax=//p" "$kit/systemd/$1")"; case "$v" in *G) echo $((${v%G} * 1024)) ;; *M) echo "${v%M}" ;; esac; }
(($(mib atm-runtime.slice) + $(mib atm-build.slice) <= $(mib atm.slice))) && ok "the parent ceiling covers both children" || bad "parent ceiling is below the children's sum"
! grep -q '^MemoryHigh' "$kit/systemd/atm.slice" && ok "the parent does not throttle services because of a build" || bad "MemoryHigh on atm.slice"

# ---------- prepare-server.sh ----------
for tool in nginx certbot; do printf '#!/bin/sh\nexit 0\n' >"$T/shims/$tool"; chmod +x "$T/shims/$tool"; done
before_prepare="$(snapshot)"
expect_success "prepare-server dry run reaches the end" "$scripts/prepare-server.sh"
[[ "$(snapshot)" == "$before_prepare" ]] && ok "prepare-server dry run changed no file" || bad "prepare-server dry run changed files"
for unit in atm.slice atm-runtime.slice atm-build.slice; do grep -q "systemd/system/$unit" <<<"$LAST" && ok "prepare-server installs $unit" || bad "prepare-server installs $unit"; done
[[ "$(grep -c 'corepack.* PATH=\|env PATH=.*runtime/node/bin:.*corepack' <<<"$LAST")" == 2 ]] && ok "both Corepack calls put the private Node.js first on PATH" || bad "Corepack PATH" "$(grep corepack <<<"$LAST")"
badkit="$T/badkit"; cp -r "$kit" "$badkit"; echo '[Unit]' >"$badkit/systemd/other.service"
expect_failure "prepare-server refuses a foreign unit before any change" "non-ATM unit: other.service" "$badkit/scripts/prepare-server.sh"
! grep -q 'useradd\|install -d' <<<"$LAST" && ok "the refusal comes before users and directories" || bad "refusal came late" "$LAST"
expect_failure "a missing private Node.js is an error, not a fallback" "expected v24" bash -c ". '$scripts/lib.sh'; ATM_NODE_DIR=/nonexistent; require_private_node 24.11.0"

expect_failure "release removal refuses paths outside releases" "not under" bash -c ". '$scripts/lib.sh'; safe_remove_release /etc"
expect_failure "release removal refuses the active release" "active release" bash -c ". '$scripts/lib.sh'; safe_remove_release \"\$ATM_RELEASES/$old\""

# ---------- deploy.sh ----------
expect_failure "deploy rejects a missing or short sha" "40-character" "$scripts/deploy.sh" abc123
expect_failure "deploy rejects unknown options" "unknown argument" "$scripts/deploy.sh" "$new" --force

printf '%s\n' 1_base >"$APPLIED"
fake_release "$new" 1_base 2_additive
before="$(snapshot)"
: >"$CALLS"
expect_success "deploy dry run with additive migrations" "$scripts/deploy.sh" "$new"
[[ "$(snapshot)" == "$before" ]] && ok "deploy dry run changed no file" || bad "deploy dry run changed files"
grep -q 'pending additive 2_additive' <<<"$LAST" && ok "deploy reports the pending migration" || bad "deploy reports the pending migration" "$LAST"
for step in "backup.sh --apply --verify --label=pre-deploy-222222222222" "migrate deploy" "atm_systemctl restart atm-api.service" "atm_systemctl restart atm-web.service atm-admin.service" "ln -sfn"; do
  grep -qF "$step" <<<"$LAST" && ok "deploy plans: $step" || bad "deploy plans: $step" "$LAST"
done
if grep -vE '^(systemctl is-active --quiet atm-postgres.service|runuser .*psql.*|curl .*)$' "$CALLS" | grep -q .; then
  bad "deploy dry run executed only read-only commands" "$(cat "$CALLS")"
else ok "deploy dry run executed only read-only commands"; fi
if grep -Eiq 'nginx|pm2|apt|reboot|docker|systemctl (restart|stop|reload) [^a]' <<<"$LAST"; then
  bad "deploy never plans actions outside ATM" "$LAST"
else ok "deploy never plans actions outside ATM"; fi

rm -rf "$ATM_PREFIX/opt/atm/releases/$new"
fake_release "$new" 1_base 3_conditional
expect_failure "deploy stops on conditional migrations without acceptance" "accept-conditional" "$scripts/deploy.sh" "$new"
expect_success "deploy proceeds on conditional migrations with acceptance" "$scripts/deploy.sh" "$new" --accept-conditional

rm -rf "$ATM_PREFIX/opt/atm/releases/$new"
fake_release "$new" 1_base 4_breaking
expect_failure "deploy stops on breaking migrations without --allow-breaking" "allow-breaking" "$scripts/deploy.sh" "$new"
expect_success "deploy with --allow-breaking plans a stop before migrating" "$scripts/deploy.sh" "$new" --allow-breaking
grep -qF "atm_systemctl stop atm-api.service atm-web.service atm-admin.service" <<<"$LAST" && ok "breaking deploy stops ATM services first" || bad "breaking deploy stops ATM services first" "$LAST"

printf '%s\n' 1_base 2_additive 9_newer >"$APPLIED"
rm -rf "$ATM_PREFIX/opt/atm/releases/$new"
fake_release "$new" 1_base 2_additive
expect_failure "deploy refuses an older release (unknown applied migrations)" "rollback.sh" "$scripts/deploy.sh" "$new"
printf '%s\n' 1_base >"$APPLIED"

printf 'MemTotal: 8130000 kB\nMemAvailable: 2000000 kB\n' >"$T/meminfo"
expect_failure "deploy refuses when memory is low" "below 3.5 GiB" "$scripts/deploy.sh" "$new"
printf 'MemTotal: 8130000 kB\nMemAvailable: 6400000 kB\n' >"$T/meminfo"
printf '1.90 1.20 0.90 1/300 1\n' >"$T/loadavg"
expect_failure "deploy refuses when the host is busy" "load average" "$scripts/deploy.sh" "$new"
printf '0.20 0.15 0.10 1/300 1\n' >"$T/loadavg"
expect_failure "deploy refuses when a non-ATM process holds an ATM port" "port 4400" \
  env SHIM_SS='LISTEN 0 511 127.0.0.1:4400 0.0.0.0:* users:(("node",pid=4242,fd=20))' SHIM_SS_PORT=4400 SHIM_PS_UNIT=pm2-root.service "$scripts/deploy.sh" "$new"
expect_success "deploy accepts a port held by an ATM unit" \
  env SHIM_SS='LISTEN 0 511 127.0.0.1:4400 0.0.0.0:* users:(("node",pid=4242,fd=20))' SHIM_SS_PORT=4400 SHIM_PS_UNIT=atm-api.service "$scripts/deploy.sh" "$new"
expect_failure "deploy refuses the current release" "already the current release" "$scripts/deploy.sh" "$old"

! grep -q -- '--allow-empty' <<<"$("$scripts/deploy.sh" "$new" 2>&1)" && ok "a later deploy never accepts an empty database" || bad "later deploy passes --allow-empty"
rm -f "$ATM_PREFIX/opt/atm/current"
[[ "$(bash -c ". '$scripts/lib.sh'; current_release")" == none ]] && ok "no current link means no release" || bad "current_release without a link"
ln -s "$ATM_PREFIX/opt/atm/releases/missing" "$ATM_PREFIX/opt/atm/current"
expect_failure "a dangling current link is an error, not a first deploy" "missing release" "$scripts/deploy.sh" "$new"
rm -f "$ATM_PREFIX/opt/atm/current"
expect_success "first deploy dry run" "$scripts/deploy.sh" "$new"
grep -q 'current=none' <<<"$LAST" && ok "first deploy sees no previous release" || bad "first deploy previous release" "$LAST"
grep -q -- '--allow-empty' <<<"$LAST" && ok "first deploy may back up an empty database" || bad "first deploy --allow-empty" "$LAST"
echo '{"result":"success"}' >"$ATM_PREFIX/opt/atm/deployments.log"
! grep -q -- '--allow-empty' <<<"$("$scripts/deploy.sh" "$new" 2>&1)" && ok "a lost current link does not make it a first deploy" || bad "lost current link passes --allow-empty"
rm -f "$ATM_PREFIX/opt/atm/deployments.log"

# ---------- rollback.sh ----------
rm -rf "$ATM_PREFIX/opt/atm/current"
ln -s "$ATM_PREFIX/opt/atm/releases/$new" "$ATM_PREFIX/opt/atm/current"
printf '%s\n' 1_base 2_additive >"$APPLIED"
expect_success "rollback dry run across an additive migration" "$scripts/rollback.sh" "$old"
grep -qF "atm_systemctl reset-failed atm-api.service atm-web.service atm-admin.service" <<<"$LAST" && ok "rollback clears a crash loop's start limit first" || bad "rollback reset-failed" "$LAST"
grep -qF "atm_systemctl restart atm-api.service" <<<"$LAST" && ok "rollback restarts ATM services only" || bad "rollback restarts ATM services only" "$LAST"
for kind in 3_conditional 4_breaking; do
  rm -rf "$ATM_PREFIX/opt/atm/releases/$new"
  fake_release "$new" 1_base "$kind"
  printf '%s\n' 1_base "$kind" >"$APPLIED"
  if [[ "$kind" == 3_conditional ]]; then
    expect_failure "rollback stops on conditional migrations without acceptance" "accept-conditional" "$scripts/rollback.sh" "$old"
    expect_success "rollback proceeds on conditional migrations with acceptance" "$scripts/rollback.sh" "$old" --accept-conditional
  else
    expect_failure "rollback refuses across a breaking migration" "restore.sh" "$scripts/rollback.sh" "$old" --accept-conditional
  fi
done
expect_failure "rollback refuses a release that is not built here" "not a complete build" "$scripts/rollback.sh" 3333333333333333333333333333333333333333

# ---------- other scripts ----------
expect_failure "restore requires explicit confirmation" "confirm=RESTORE_ATM_DATABASE" "$scripts/restore.sh" "$ATM_PREFIX/var/backups/atm/atm-x.dump"
expect_failure "restore refuses dumps outside the backup directory" "usage" "$scripts/restore.sh" /tmp/x.dump --confirm=RESTORE_ATM_DATABASE
expect_failure "verify-backup refuses dumps outside the backup directory" "usage" "$scripts/verify-backup.sh" /etc/passwd
expect_failure "remove-atm requires explicit confirmation" "confirm=REMOVE_ATM" "$scripts/remove-atm.sh"
expect_success "remove-atm dry run" "$scripts/remove-atm.sh" --confirm=REMOVE_ATM
grep -q 'kept: /var/lib/atm-postgres' <<<"$LAST" && ok "remove-atm keeps data by default" || bad "remove-atm keeps data by default" "$LAST"
expect_failure "nginx-site validates its arguments" "usage" "$scripts/nginx-site.sh" othersite live
expect_success "nginx-site dry run does not reload Nginx" "$scripts/nginx-site.sh" api pending
grep -q 'NOT reloaded' <<<"$LAST" && ok "nginx-site reloads only with --reload" || bad "nginx-site reloads only with --reload" "$LAST"

# Boot start is opt-in, and the access slots refuse unsafe use.
expect_success "setup-postgres dry run" "$scripts/setup-postgres.sh"
grep -q 'systemctl enable' <<<"$LAST" && bad "setup-postgres leaves boot start alone" "$LAST" || ok "setup-postgres leaves boot start alone"
expect_success "setup-postgres --enable-at-boot dry run" "$scripts/setup-postgres.sh" --enable-at-boot
grep -q 'systemctl enable atm-postgres' <<<"$LAST" && ok "boot start only with --enable-at-boot" || bad "boot start only with --enable-at-boot" "$LAST"
expect_success "gate-access is a dry run by default" "$scripts/gate-access.sh" grant web 1
for args in 'grant other 1' 'grant web 13' 'grant web 0' 'grant web' 'grant web 1 --days=91' 'grant web 1 --days=0' 'open web 1' 'grant web ../x'; do
  # shellcheck disable=SC2086
  expect_failure "gate-access refuses: $args" "usage" "$scripts/gate-access.sh" $args --apply
done

# generate-secrets: real run inside the sandbox (needs root for chown).
if [[ "$(id -u)" == 0 ]]; then
  getent group atmdb >/dev/null || groupadd atmdb 2>/dev/null || addgroup -S atmdb 2>/dev/null
  rm -rf "$ATM_PREFIX/etc/atm"
  expect_success "generate-secrets writes the environment files" "$scripts/generate-secrets.sh" --apply
  out="$LAST"
  for file in api web admin migrate; do
    mode="$(stat -c %a "$ATM_PREFIX/etc/atm/$file.env")"
    [[ "$mode" == 600 ]] && ok "$file.env is mode 600" || bad "$file.env is mode $mode"
  done
  leaked=0
  while IFS='=' read -r _ v; do [[ ${#v} -ge 32 && "$out" == *"$v"* ]] && leaked=1; done < <(grep -E '^[A-Z_]+=' "$ATM_PREFIX/etc/atm/api.env")
  ((leaked == 0)) && ok "generate-secrets printed no value" || bad "generate-secrets printed a value"
  id atmdb >/dev/null 2>&1 || useradd --system --no-create-home -g atmdb atmdb 2>/dev/null || adduser -S -D -H -G atmdb atmdb
  etc_mode() { stat -c '%a %U:%G' "$ATM_PREFIX/etc/atm"; }
  [[ "$(etc_mode)" == "710 root:atmdb" ]] && ok "/etc/atm is 0710 root:atmdb after generate-secrets" || bad "/etc/atm is $(etc_mode)"
  bash -c ". '$scripts/lib.sh'; ATM_APPLY=1; ensure_atm_etc" 2>/dev/null
  [[ "$(etc_mode)" == "710 root:atmdb" ]] && ok "/etc/atm keeps that mode on repeated runs" || bad "/etc/atm became $(etc_mode)"
  sums="$(sha256sum "$ATM_PREFIX"/etc/atm/*.env)"
  expect_failure "generate-secrets never overwrites" "refusing to overwrite" "$scripts/generate-secrets.sh" --apply
  [[ "$(sha256sum "$ATM_PREFIX"/etc/atm/*.env)" == "$sums" && "$(etc_mode)" == "710 root:atmdb" ]] && ok "the refused rerun changed no secret and no mode" || bad "refused rerun changed something"
  # Fill the pending SMTP values with synthetic data; then the real check must pass.
  sed -i -e 's/^AUTH_SMTP_HOST=$/AUTH_SMTP_HOST=smtp.provider.test/' -e 's/^AUTH_SMTP_USER=$/AUTH_SMTP_USER=synthetic/' \
    -e 's/^AUTH_SMTP_PASSWORD=$/AUTH_SMTP_PASSWORD=synthetic-test-credential/' "$ATM_PREFIX/etc/atm/api.env"
  expect_success "generated files pass check.mjs (infrastructure, permissions)" node "$kit/check.mjs" --stage=infrastructure --dir="$ATM_PREFIX/etc/atm" --permissions
  expect_failure "generated files are blocked at launch until Cloudinary is set" "required-for-launch" node "$kit/check.mjs" --stage=launch --dir="$ATM_PREFIX/etc/atm"
  grep -q '^proxy_set_header X-ATM-Ingress-Key "' "$ATM_PREFIX/etc/nginx/atm/private/edge-key.conf" && ok "edge key include written" || bad "edge key include written"
  edge="$(sed -n 's/^INGRESS_EDGE_KEY=//p' "$ATM_PREFIX/etc/atm/api.env")"
  grep -qF "\"$edge\"" "$ATM_PREFIX/etc/nginx/atm/private/edge-key.conf" && ok "edge key matches api.env" || bad "edge key matches api.env"
else
  printf 'skip generate-secrets (needs root for chown)\n'
fi

printf '\n%d passed, %d failed\n' "$pass" "$fail"
((fail == 0)) # must stay last: it is the exit status
