#!/usr/bin/env bash
# One-time host preparation for Assam Tea Mandi. Dry run unless --apply.
#
# Creates only ATM-owned things: the system users atm and atmdb, directories
# under /opt/atm, /etc/atm, /var/lib/atm-postgres, /var/backups/atm,
# /var/www/atm-acme and /etc/nginx/atm, a private Node.js runtime and pnpm,
# the repository clone, and the atm-* systemd unit files.
#
# It never runs apt or dpkg -i, never changes the global Node.js, PM2, other
# users, other services, Nginx sites, firewall rules or kernel settings, and
# never reloads Nginx or restarts any service. needrestart is not involved
# because no package is installed; if a later step ever needs apt, run it with
# NEEDRESTART_MODE=l so that no service is restarted automatically.
#
#   sudo deploy/production/scripts/prepare-server.sh            # dry run
#   sudo deploy/production/scripts/prepare-server.sh --apply
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
kit="$(cd "$here/.." && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
# shellcheck source=../versions.env
. "$kit/versions.env"
parse_apply_flag "$@"
require_root
require_ubuntu_2404

ATM_REPO_URL="${ATM_REPO_URL:-https://github.com/insight-edge-dev/assamteamandi.git}"

log "ATM host preparation (apply=$ATM_APPLY)"

# 1. Tools that must already exist. Missing tools stop the run: nothing is installed.
missing=()
for tool in git curl tar xz sha256sum gpg gpgv dpkg-deb ss runuser systemd-run flock openssl nginx certbot; do
  command -v "$tool" >/dev/null 2>&1 || missing+=("$tool")
done
((${#missing[@]} == 0)) || die "missing tools (install is out of scope, ask the owner): ${missing[*]}"

# 2. Ports and names that must be free before ATM claims them.
for port in "${ATM_PORTS[@]}"; do
  port_available_for_atm "$port" || die "port $port is in use by a non-ATM process"
done
for unit in "${ATM_APP_UNITS[@]}" atm-postgres.service; do
  if [[ -e "$ATM_PREFIX/etc/systemd/system/$unit" ]] && ! grep -q 'Assam Tea Mandi' "$ATM_PREFIX/etc/systemd/system/$unit"; then
    die "$unit exists and is not an ATM unit"
  fi
done

for unit in "$kit"/systemd/*; do # before anything changes, not halfway through
  atm_unit_allowed "$(basename "$unit")" || die "kit contains a non-ATM unit: $(basename "$unit")"
done

# 3. System users without login shells or sudo rights.
ensure_user() {
  local user="$1" home="$2"
  if id "$user" >/dev/null 2>&1; then
    log "user $user exists"
  else
    run useradd --system --user-group --home-dir "$home" --no-create-home --shell /usr/sbin/nologin "$user"
  fi
}
ensure_user atm /opt/atm
ensure_user atmdb /var/lib/atm-postgres

# 4. Directories (owner:group mode path).
ensure_atm_etc
while read -r owner mode path; do
  run install -d -o "${owner%%:*}" -g "${owner##*:}" -m "$mode" "$ATM_PREFIX$path"
done <<'EOF'
root:atm 0755 /opt/atm
atm:atm 0755 /opt/atm/releases
root:root 0755 /opt/atm/bin
root:root 0755 /opt/atm/runtime
root:root 0755 /opt/atm/pgsql
atm:atm 0750 /opt/atm/repo
atm:atm 0750 /opt/atm/pnpm-store
atm:atm 0750 /opt/atm/cache
root:atmdb 0750 /etc/atm/postgresql
root:atmdb 0750 /etc/atm/secrets
atmdb:atmdb 0700 /var/lib/atm-postgres
atmdb:atmdb 0700 /var/backups/atm
root:root 0700 /var/backups/atm-config
root:root 0755 /var/www/atm-acme
root:root 0755 /etc/nginx/atm
root:root 0755 /etc/nginx/atm/snippets
root:root 0755 /etc/nginx/atm/sites
root:root 0755 /etc/nginx/atm/enabled
root:root 0700 /etc/nginx/atm/private
EOF
run touch "$ATM_DEPLOY_LOG"
run chown root:root "$ATM_DEPLOY_LOG"
run chmod 0644 "$ATM_DEPLOY_LOG"

# 5. Private Node.js runtime, verified against the pinned SHA-256.
node_dir="$ATM_RUNTIME/node-v$NODE_VERSION"
if [[ -x "$node_dir/bin/node" ]]; then
  log "Node.js $NODE_VERSION already present"
else
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  run curl -fsSL --proto '=https' -o "$work/$NODE_TARBALL" "https://nodejs.org/dist/v$NODE_VERSION/$NODE_TARBALL"
  if [[ "$ATM_APPLY" == 1 ]]; then
    echo "$NODE_SHA256  $work/$NODE_TARBALL" | sha256sum -c --quiet - || die "Node.js tarball checksum mismatch"
  fi
  run install -d -o root -g root -m 0755 "$node_dir"
  run tar -xJf "$work/$NODE_TARBALL" -C "$node_dir" --strip-components=1 --no-same-owner
fi
run ln -sfn "$node_dir" "$ATM_NODE_DIR"

# 6. pnpm via the Corepack bundled with that Node.js, shims in /opt/atm/runtime/bin.
# Corepack's launcher is "#!/usr/bin/env node", so the private Node.js must come
# first on PATH here: otherwise the host's global Node.js would run it.
[[ "$ATM_APPLY" != 1 ]] || require_private_node "$NODE_VERSION"
private_path="$ATM_NODE_DIR/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export COREPACK_HOME="$ATM_RUNTIME/corepack"
run install -d -o root -g root -m 0755 "$ATM_RUNTIME/bin" "$COREPACK_HOME"
run env PATH="$private_path" COREPACK_HOME="$COREPACK_HOME" "$ATM_NODE_DIR/bin/corepack" enable --install-directory "$ATM_RUNTIME/bin" pnpm
run env PATH="$private_path" COREPACK_HOME="$COREPACK_HOME" COREPACK_ENABLE_DOWNLOAD_PROMPT=0 "$ATM_NODE_DIR/bin/corepack" install -g "pnpm@$PNPM_VERSION"
run chmod -R a+rX "$COREPACK_HOME"

# 7. Repository clone (public, read-only for deploys; no credentials stored).
if [[ -d "$ATM_REPO/.git" ]]; then
  log "repository clone present"
else
  run runuser -u atm -- git clone --no-checkout "$ATM_REPO_URL" "$ATM_REPO"
fi

# 8. Kit scripts and unit files (atm-* only), then a daemon-reload, which
# rereads unit files and restarts nothing.
for file in lib.sh deploy.sh rollback.sh backup.sh verify-backup.sh restore.sh status.sh \
  config-backup.sh nginx-site.sh gate-access.sh remove-atm.sh migrations.mjs nginx-defaults.mjs; do
  run install -o root -g root -m 0755 "$here/$file" "$ATM_BIN/$file"
done
run install -o root -g root -m 0644 "$kit/versions.env" "$ATM_BIN/versions.env"
for unit in "$kit"/systemd/*; do
  name="$(basename "$unit")"
  run install -o root -g root -m 0644 "$unit" "$ATM_PREFIX/etc/systemd/system/$name"
done
run atm_systemctl daemon-reload

log "done. Next: setup-postgres.sh, generate-secrets.sh, then docs/99 section 3."
