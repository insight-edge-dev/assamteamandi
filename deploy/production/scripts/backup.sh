#!/usr/bin/env bash
# Logical backup of the ATM database. Dry run unless --apply.
# Runs as atmdb (atm-backup.service) or as root (switches to atmdb).
#
#   backup.sh --apply [--label=pre-deploy-<sha>] [--verify [--allow-empty]]
#
# --allow-empty (deploy.sh, first deploy only) lets --verify accept a database
# with no user objects. Emptiness is measured on the live database before the
# dump and proven again on the restored copy. Without it, or as soon as the
# database holds anything, the full check applies: an empty nightly backup
# after launch would mean lost data and must fail.
#
# Writes /var/backups/atm/atm-<UTC time>-<label>.dump (pg_dump custom format)
# plus a .sha256 file. Retention: nightly dumps older than ATM_BACKUP_DAYS
# (default 14) are deleted, but the newest ATM_BACKUP_KEEP (default 7) are
# always kept; labelled dumps (pre-deploy, pre-restore) are kept for
# ATM_LABELLED_DAYS (default 30). Backups stay on this disk: copying them off
# the host is a launch blocker the owner decides (docs/99 section 6).
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
# Backups belong to the instance user: switch to it when started as root.
if [[ "$(id -u)" == 0 ]]; then exec runuser -u "$ATM_DB_OSUSER" -- "$0" "$@"; fi
umask 077
parse_apply_flag "$@"
label=nightly
verify=0
allow_empty=0
for arg in "$@"; do
  case "$arg" in
    --label=*) label="${arg#--label=}" ;;
    --verify) verify=1 ;;
    --allow-empty) allow_empty=1 ;;
    --apply) ;;
    *) die "unknown argument: $arg" ;;
  esac
done
[[ "$label" =~ ^[a-z0-9-]{1,80}$ ]] || die "label must be lowercase letters, digits and dashes"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$ATM_BACKUPS/atm-$stamp-$label.dump"
free_kb="$(df -Pk "$ATM_BACKUPS" 2>/dev/null | awk 'NR==2{print $4}')"
((${free_kb:-0} > 2 * 1024 * 1024)) || [[ "$ATM_APPLY" != 1 ]] || die "less than 2 GB free for backups"

verify_args=(--apply)
if ((verify && allow_empty)) && [[ "$ATM_APPLY" == 1 ]]; then
  objects="$(user_object_count "$ATM_DB")" || die "cannot inspect the database"
  if [[ "$objects" == 0 ]]; then
    log "the database is genuinely empty (first deploy)"
    verify_args+=(--expect-empty)
  fi
fi

run atm_pg pg_dump -d "$ATM_DB" --format=custom --compress=6 --no-password --file="$file.partial"
if [[ "$ATM_APPLY" == 1 ]]; then
  atm_pg pg_restore --list "$file.partial" >/dev/null || die "backup is unreadable"
  mv -T "$file.partial" "$file"
  (cd "$ATM_BACKUPS" && sha256sum "$(basename "$file")" >"$(basename "$file").sha256")
  log "backup written: $file ($(du -h "$file" | cut -f1))"
fi

if ((verify)); then
  run "$here/verify-backup.sh" "$file" "${verify_args[@]}"
fi

# Retention (only files this script names; never anything else).
prune() {
  local pattern="$1" days="$2" keep="$3" index=0 path
  while IFS= read -r path; do
    index=$((index + 1))
    ((index <= keep)) && continue
    if [[ -n "$(find "$path" -maxdepth 0 -mtime "+$days" 2>/dev/null)" ]]; then
      run rm -f -- "$path" "$path.sha256"
    fi
  done < <(find "$ATM_BACKUPS" -maxdepth 1 -type f -name "$pattern" -printf '%T@ %p\n' 2>/dev/null | sort -rn | cut -d' ' -f2-)
}
prune 'atm-*-nightly.dump' "${ATM_BACKUP_DAYS:-14}" "${ATM_BACKUP_KEEP:-7}"
prune 'atm-*-pre-*.dump' "${ATM_LABELLED_DAYS:-30}" 3
