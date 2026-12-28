#!/usr/bin/env bash
# Installs ATM's private PostgreSQL 17 instance. Dry run unless --apply.
#
# The PGDG packages are NOT installed with apt or dpkg: doing so would replace
# the shared libpq5 library that other software on this host links against.
# Instead the three pinned .deb files are verified (signed InRelease ->
# Packages index -> pinned SHA-256) and unpacked with dpkg-deb -x into
# /opt/atm/pgsql/<release>. The instance runs as atmdb on 127.0.0.1:5433 with
# its own data directory, socket directory and configuration.
#
#   sudo deploy/production/scripts/setup-postgres.sh            # dry run
#   sudo deploy/production/scripts/setup-postgres.sh --apply
#   sudo deploy/production/scripts/setup-postgres.sh --apply --fetch-only
#        (download, verify, unpack and check libraries only; no instance)
#   ... --apply --enable-at-boot
#        (also start with the server; never done unless this is given)
#
# Requires generate-secrets.sh to have written /etc/atm/secrets/db-*.password.
# Older pinned releases leave the main index: set PGDG_BASE to
# https://apt-archive.postgresql.org/pub/repos/apt and PGDG_SUITE to
# noble-pgdg-archive, or pin a newer release in a reviewed commit.
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
kit="$(cd "$here/.." && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
# shellcheck source=../versions.env
. "$kit/versions.env"
parse_apply_flag "$@"
fetch_only=0
[[ " $* " == *" --fetch-only "* ]] && fetch_only=1
enable_at_boot=0
[[ " $* " == *" --enable-at-boot "* ]] && enable_at_boot=1
require_root
((fetch_only)) || require_ubuntu_2404

PGDG_BASE="${ATM_PGDG_BASE:-$PGDG_BASE}"
PGDG_SUITE="${ATM_PGDG_SUITE:-$PGDG_SUITE}"
target="$ATM_PG_HOME/$PG_RELEASE"
secrets="$ATM_ETC/secrets"

if ((!fetch_only)); then
  id atmdb >/dev/null 2>&1 || [[ "$ATM_APPLY" != 1 ]] || die "run prepare-server.sh first"
  for file in db-owner.password db-app.password; do
    [[ -s "$secrets/$file" || "$ATM_APPLY" != 1 ]] || die "missing $secrets/$file (run generate-secrets.sh)"
  done
  port_available_for_atm "$ATM_PGPORT" || die "port $ATM_PGPORT is in use by a non-ATM process"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export GNUPGHOME="$work/gnupg" # throwaway keyring; root's keyring is untouched
mkdir -m 0700 "$GNUPGHOME"

fetch() { curl -fsSL --proto '=https' --retry 3 -o "$2" "$1"; }

if [[ -x "$target/usr/lib/postgresql/17/bin/postgres" ]]; then
  log "PostgreSQL $PG_RELEASE already unpacked"
elif [[ "$ATM_APPLY" != 1 ]]; then
  log "[dry-run] would download, verify and unpack $PG_SERVER_DEB, $PG_CLIENT_DEB, $PG_LIBPQ_DEB into $target"
else
  # 1. Signing key, checked against the pinned fingerprint.
  fetch "$PGDG_KEY_URL" "$work/pgdg.asc"
  fingerprint="$(gpg --batch --with-colons --show-keys "$work/pgdg.asc" | awk -F: '$1=="fpr"{print $10; exit}')"
  [[ "$fingerprint" == "$PGDG_KEY_FINGERPRINT" ]] || die "PGDG key fingerprint mismatch"
  gpg --batch --dearmor -o "$work/pgdg.gpg" "$work/pgdg.asc"

  # 2. Signed release file, then the package index it vouches for.
  fetch "$PGDG_BASE/dists/$PGDG_SUITE/InRelease" "$work/InRelease"
  gpgv --keyring "$work/pgdg.gpg" "$work/InRelease" 2>/dev/null || die "InRelease signature invalid"
  index_hash="$(awk '/^SHA256:/{s=1;next} /^[A-Za-z]/{s=0} s && $3=="main/binary-amd64/Packages.gz"{print $1}' "$work/InRelease")"
  [[ "$index_hash" =~ ^[0-9a-f]{64}$ ]] || die "Packages.gz not listed in InRelease"
  fetch "$PGDG_BASE/dists/$PGDG_SUITE/main/binary-amd64/Packages.gz" "$work/Packages.gz"
  echo "$index_hash  $work/Packages.gz" | sha256sum -c --quiet - || die "Packages.gz checksum mismatch"
  gzip -dc "$work/Packages.gz" >"$work/Packages"

  # 3. Each pinned package must be in the signed index with the pinned hash.
  for pair in "$PG_SERVER_DEB:$PG_SERVER_SHA256" "$PG_CLIENT_DEB:$PG_CLIENT_SHA256" "$PG_LIBPQ_DEB:$PG_LIBPQ_SHA256"; do
    deb="${pair%%:*}" sum="${pair##*:}"
    listed="$(awk -v f="$deb" '$1=="Filename:"{hit=($2==f)} hit && $1=="SHA256:"{print $2; exit}' "$work/Packages")"
    [[ "$listed" == "$sum" ]] || die "$(basename "$deb"): not in the signed index with the pinned hash"
    fetch "$PGDG_BASE/$deb" "$work/$(basename "$deb")"
    echo "$sum  $work/$(basename "$deb")" | sha256sum -c --quiet - || die "$(basename "$deb"): checksum mismatch"
  done

  # 4. Unpack (no maintainer scripts run, no dpkg database entry).
  install -d -m 0755 "$target.tmp"
  for deb in "$PG_SERVER_DEB" "$PG_CLIENT_DEB" "$PG_LIBPQ_DEB"; do
    dpkg-deb -x "$work/$(basename "$deb")" "$target.tmp"
  done
  [[ "$(id -u)" != 0 ]] || chown -R root:root "$target.tmp"
  chmod -R go-w "$target.tmp"
  mv -T "$target.tmp" "$target"
fi
run ln -sfn "$target" "$ATM_PG_HOME/current"

# 5. Every shared library must resolve (LLVM is only needed for JIT, which is off).
if [[ "$ATM_APPLY" == 1 ]]; then
  for binary in postgres initdb pg_ctl psql pg_dump pg_restore createdb dropdb; do
    unresolved="$(LD_LIBRARY_PATH="$ATM_PG_LIB" ldd "$ATM_PG_BIN/$binary" | awk '/not found/{print $1}')"
    [[ -z "$unresolved" ]] || die "$binary: unresolved libraries: $unresolved"
  done
  LD_LIBRARY_PATH="$ATM_PG_LIB" "$ATM_PG_BIN/postgres" --version
  LD_LIBRARY_PATH="$ATM_PG_LIB" "$ATM_PG_BIN/psql" --version
fi
if ((fetch_only)); then
  log "fetch-only: binaries verified and unpacked in $target"
  exit 0
fi

# 6. Configuration (root-owned, readable by atmdb).
for file in postgresql.conf pg_hba.conf pg_ident.conf roles.sql; do
  run install -o root -g atmdb -m 0640 "$kit/postgresql/$file" "$ATM_ETC/postgresql/$file"
done

if [[ "$ATM_APPLY" == 1 ]]; then
  for file in "$ATM_ETC"/postgresql/{postgresql,pg_hba,pg_ident}.conf "$secrets"/db-{owner,app}.password; do
    runuser -u atmdb -- test -r "$file" || die "atmdb cannot read $file (check the modes of $ATM_ETC)"
  done
fi

# 7. Cluster initialisation, once. The superuser is atmdb (peer, socket only).
if [[ -s "$ATM_PGDATA/PG_VERSION" ]]; then
  log "data directory already initialised"
else
  run install -d -o atmdb -g atmdb -m 0700 "$(dirname "$ATM_PGDATA")" "$ATM_PGDATA"
  run runuser -u atmdb -- env LD_LIBRARY_PATH="$ATM_PG_LIB" "$ATM_PG_BIN/initdb" \
    -D "$ATM_PGDATA" --username=atmdb --auth-local=peer --auth-host=reject \
    --encoding=UTF8 --locale=C.UTF-8 --data-checksums
fi

# 8. Start the ATM instance only, then create roles and the database.
# Boot start is an explicit choice: without the option it is left as it is.
if ((enable_at_boot)); then run atm_systemctl enable atm-postgres.service; fi
run atm_systemctl start atm-postgres.service
if [[ "$ATM_APPLY" == 1 ]]; then
  for _ in $(seq 1 30); do
    atm_pg psql -d postgres -XAtqc 'select 1' >/dev/null 2>&1 && break
    sleep 1
  done
fi
run atm_pg psql -X -q -d postgres \
  -v owner_password_file="$secrets/db-owner.password" \
  -v app_password_file="$secrets/db-app.password" \
  -f "$ATM_ETC/postgresql/roles.sql"
log "ATM PostgreSQL ready on 127.0.0.1:$ATM_PGPORT (database $ATM_DB)."
