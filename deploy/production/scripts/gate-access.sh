#!/usr/bin/env bash
# Access slots for the pre-launch gate of the marketplace and the Admin. The
# gate works from any network: no address is ever checked. Dry run unless
# --apply. Only "init" needs an Nginx reload (nginx-site.sh); grant, renew and
# revoke take effect at once.
#
#   gate-access.sh init --apply                        random cookie tokens, 12 slots per host
#   gate-access.sh grant  <web|admin> <1-12> [--days=30] --apply   one person per slot
#   gate-access.sh renew  <web|admin> <1-12> [--days=30] --apply   same person, same password
#   gate-access.sh revoke <web|admin> <1-12> --apply   ends password and cookie at once
#   gate-access.sh list
#
# - The password is written to /etc/atm/access/<host>-<slot>.txt (root 0600) and
#   never printed. Delete that file once the person has it.
# - A slot is never given to a second person: its cookie token stays the same,
#   so a former holder's cookie would work again. grant refuses a used slot.
# - Expiry is enforced by the server: Nginx needs a marker file for today.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
parse_apply_flag "$@"
require_root
umask 077
readonly slots=12
command="${1:-}" host="${2:-}" slot="${3:-}" days=30
etc="$ATM_PREFIX/etc/nginx/atm" out="$ATM_ETC/access"
gate="$etc/gate" private="$etc/private"
usage() { die "usage: gate-access.sh init | grant|renew|revoke <web|admin> <1-$slots> [--days=1..90] | list  [--apply]"; }

for arg in "$@"; do
  case "$arg" in
    --days=*) days="${arg#--days=}" ;;
    --apply | init | grant | renew | revoke | list | web | admin | [0-9] | [0-9][0-9]) ;;
    *) usage ;;
  esac
done
[[ "$days" =~ ^[1-9][0-9]?$ ]] && ((days <= 90)) || usage
case "$command" in
  init | list) ;;
  grant | renew | revoke) [[ "$host" =~ ^(web|admin)$ && "$slot" =~ ^[1-9][0-9]?$ ]] && ((slot <= slots)) || usage ;;
  *) usage ;;
esac

random() { # length: letters and digits only
  local value
  value="$(openssl rand -base64 128 | tr -dc 'A-Za-z0-9')"
  ((${#value} >= $1)) || die "random source failure"
  printf '%s' "${value:0:$1}"
}
markers() { find "${gate:?}/on" -maxdepth 1 -type f -name "$host-$slot.*" "$@"; }
allow_days() { # one empty, non-secret marker per day, today included
  local offset
  for ((offset = 0; offset <= days; offset++)); do
    install -o root -g root -m 0644 /dev/null "$gate/on/$host-$slot.$(date -d "+$offset day" +%F)"
  done
}
write_passwords() { # stdin -> the host's password file, readable by Nginx workers
  local tmp
  tmp="$(mktemp "$gate/.new.XXXXXX")"
  cat >"$tmp"
  chown root:www-data "$tmp"
  chmod 0640 "$tmp"
  mv -T "$tmp" "$gate/$host.htpasswd"
}
others() { grep -v "^slot$slot:" "$gate/$host.htpasswd" || true; }

if [[ "$command" == list ]]; then
  for host in web admin; do
    for ((slot = 1; slot <= slots; slot++)); do
      [[ -e "$gate/used/$host-$slot" ]] || continue
      last="$(markers -printf '%f\n' | sort | tail -1)"
      printf '%s %s: %s\n' "$host" "$slot" "$([[ -n "$last" ]] && echo "until ${last##*.}" || echo revoked)"
    done
  done
  exit 0
fi
if [[ "$ATM_APPLY" != 1 ]]; then
  log "[dry-run] would $command ${host:+$host slot $slot} (days=$days)"
  exit 0
fi

if [[ "$command" == init ]]; then
  [[ ! -e "$private/gate-map.conf" ]] || die "$private/gate-map.conf exists; refusing to replace the slots"
  install -d -o root -g www-data -m 0750 "$gate" "$gate/on"
  install -d -o root -g root -m 0700 "$gate/used" "$private"
  for host in web admin; do
    install -o root -g www-data -m 0640 /dev/null "$gate/$host.htpasswd"
    checks="" cookies=""
    for ((slot = 1; slot <= slots; slot++)); do
      token="$(random 43)"
      checks+="    \"~(?:^|;\\s*)__Host-atm_gate=$token(?:;|\$)\" $slot;"$'\n'
      cookies+="    slot$slot \"$token\";"$'\n'
    done
    # shellcheck disable=SC2016 # Nginx variables, not shell ones
    printf 'map $http_cookie $atm_%s_slot {\n    default none;\n%s}\nmap $remote_user $atm_%s_cookie {\n    default "";\n%s}\n' \
      "$host" "$checks" "$host" "$cookies"
  done >"$private/gate-map.conf.tmp"
  mv -T "$private/gate-map.conf.tmp" "$private/gate-map.conf"
  log "slots created; reload Nginx with nginx-site.sh to use them"
  exit 0
fi

[[ -s "$private/gate-map.conf" && -d "$gate/used" ]] || die "run gate-access.sh init first"
case "$command" in
  grant)
    [[ ! -e "$gate/used/$host-$slot" ]] || die "$host slot $slot was already given to someone: use a free slot, or renew for the same person"
    password="$(random 24)"
    hash="$(openssl passwd -6 -stdin <<<"$password")"
    touch "$gate/used/$host-$slot"
    { others; printf 'slot%s:%s\n' "$slot" "$hash"; } | write_passwords
    install -d -o root -g root -m 0700 "$out"
    printf 'user: slot%s\npassword: %s\n' "$slot" "$password" >"$out/$host-$slot.txt"
    allow_days
    log "$host slot $slot granted for $days days; details in $out/$host-$slot.txt"
    ;;
  renew)
    [[ -n "$(markers -print -quit)" ]] || die "$host slot $slot is not active; a revoked slot is never reopened"
    allow_days
    log "$host slot $slot renewed for $days days"
    ;;
  revoke)
    markers -delete
    others | write_passwords
    rm -f -- "${out:?}/${host:?}-${slot:?}.txt"
    log "$host slot $slot revoked"
    ;;
esac
