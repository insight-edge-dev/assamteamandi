#!/usr/bin/env bash
# Creates the production environment files from the committed templates and
# fills every [generated] value with fresh random material. Dry run unless
# --apply.
#
# - Never prints a value (only file and variable names).
# - Never overwrites: an existing target file stops the run untouched.
# - Values reach awk through its environment, never through argv.
# - The [pending] owner credentials (SMTP, Cloudinary) stay empty: edit
#   /etc/atm/api.env by hand afterwards, then run check.mjs.
#
#   sudo deploy/production/scripts/generate-secrets.sh --apply
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
kit="$(cd "$here/.." && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
umask 077

secrets="$ATM_ETC/secrets"
nginx_private="$ATM_PREFIX/etc/nginx/atm/private"
targets=("$ATM_ETC/api.env" "$ATM_ETC/web.env" "$ATM_ETC/admin.env" "$ATM_ETC/migrate.env"
  "$secrets/db-owner.password" "$secrets/db-app.password" "$nginx_private/edge-key.conf")
for file in "${targets[@]}"; do
  [[ ! -e "$file" ]] || die "$file already exists; refusing to overwrite (rotate secrets with docs/99 section 8)"
done
command -v openssl >/dev/null || die "openssl is required"

key() { openssl rand -base64 32; }        # 32 random bytes, 44 base64 characters
password() { openssl rand -hex 32; }      # 64 hex characters, URL-safe

# Fresh values, exported only to the awk child processes below.
declare -A value
for name in INGRESS_EDGE_KEY INGRESS_RELAY_KEY AUTH_SESSION_SECRET AUTH_TOKEN_ENCRYPTION_KEY \
  BETTER_AUTH_SECRET AUTH_PHONE_OTP_KEY ADMIN_AUTH_SECRET ADMIN_API_SHARED_KEY ADMIN_SESSION_ENCRYPTION_KEY; do
  value[$name]="$(key)"
done
owner_password="$(password)"
app_password="$(password)"
[[ "$owner_password" != "$app_password" ]] || die "random source failure"
if (($(printf '%s\n' "${value[@]}" | sort -u | wc -l) != ${#value[@]})); then die "random source failure"; fi

# render TEMPLATE TARGET DB_PASSWORD NAME...: copy TEMPLATE, set NAME=value for
# each NAME, and replace <generated> in DATABASE_URL with DB_PASSWORD.
render() {
  local template="$1" target="$2" db="$3"
  shift 3
  if [[ "$ATM_APPLY" != 1 ]]; then
    log "[dry-run] would write $target (generated: $* ${db:+DATABASE_URL})"
    return
  fi
  # export is a shell builtin: values never appear in any process argv.
  (
    for name in "$@"; do export "ATM_V_$name=${value[$name]}"; done
    export ATM_V_DB="$db"
    awk '
    /^[A-Z][A-Z0-9_]*=/ {
      split($0, kv, "="); name = kv[1]
      if (("ATM_V_" name) in ENVIRON) { print name "=" ENVIRON["ATM_V_" name]; next }
      if (name == "DATABASE_URL" && ENVIRON["ATM_V_DB"] != "") {
        sub(/<generated>/, ENVIRON["ATM_V_DB"]); print; next
      }
    }
    { print }' "$template" >"$target.tmp"
  )
  chmod 0600 "$target.tmp"
  chown root:root "$target.tmp"
  mv -T "$target.tmp" "$target"
  log "wrote $target"
}

ingress=(INGRESS_EDGE_KEY INGRESS_RELAY_KEY)
admin_bridge=(ADMIN_API_SHARED_KEY ADMIN_SESSION_ENCRYPTION_KEY)
ensure_atm_etc # same owner and mode as prepare-server.sh: atmdb must reach postgresql/
render "$kit/env/api.env.example" "$ATM_ETC/api.env" "$app_password" "${!value[@]}"
render "$kit/env/web.env.example" "$ATM_ETC/web.env" "" "${ingress[@]}"
render "$kit/env/admin.env.example" "$ATM_ETC/admin.env" "" "${ingress[@]}" "${admin_bridge[@]}"
render "$kit/env/migrate.env.example" "$ATM_ETC/migrate.env" "$owner_password"

# Database role passwords for roles.sql (readable by the instance user only).
write_secret() { # target content-variable group
  if [[ "$ATM_APPLY" != 1 ]]; then
    log "[dry-run] would write $1"
    return
  fi
  printf '%s' "$2" >"$1.tmp"
  chown "root:$3" "$1.tmp"
  chmod 0640 "$1.tmp"
  mv -T "$1.tmp" "$1"
  log "wrote $1"
}
run install -d -o root -g atmdb -m 0750 "$secrets"
write_secret "$secrets/db-owner.password" "$owner_password" atmdb
write_secret "$secrets/db-app.password" "$app_password" atmdb

# The edge key Nginx stamps on every proxied request (root-only include).
if [[ "$ATM_APPLY" == 1 ]]; then
  install -d -o root -g root -m 0700 "$nginx_private"
  printf 'proxy_set_header X-ATM-Ingress-Key "%s";\n' "${value[INGRESS_EDGE_KEY]}" >"$nginx_private/edge-key.conf.tmp"
  chmod 0600 "$nginx_private/edge-key.conf.tmp"
  mv -T "$nginx_private/edge-key.conf.tmp" "$nginx_private/edge-key.conf"
  log "wrote $nginx_private/edge-key.conf"
else
  log "[dry-run] would write $nginx_private/edge-key.conf"
fi

log "generated values written. Fill the [pending] SMTP and Cloudinary entries in $ATM_ETC/api.env,"
log "then: node <release>/deploy/production/check.mjs --stage=infrastructure --permissions"
