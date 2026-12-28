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

apk add --no-cache curl >/dev/null 2>&1
step "nginx (parse, neighbour impact, live probes)" bash "$kit/tests/nginx.test.sh"
step "shell dry-run and guard tests" bash "$kit/tests/scripts.test.sh"
step "PostgreSQL 17 roles, migrations, backup and restore" bash "$kit/tests/postgres.test.sh"

echo
printf '%s\n' "${results[@]}"
! printf '%s\n' "${results[@]}" | grep -q '^FAIL'
