#!/usr/bin/env bash
# Real PostgreSQL 17 test of the ATM database layer, inside a throwaway
# container only (tests/run-in-container.sh). Starts a private instance with
# the committed postgresql.conf and pg_hba.conf, runs roles.sql twice, applies
# the 24 repository migrations as atm_owner, checks the app role's privileges,
# then runs backup.sh --verify and restore.sh for real.
#
# Requires: root, PostgreSQL 17 binaries in ATM_PG_BIN, an OS user atmdb,
# runuser, node. Never run on a server.
set -uo pipefail
[[ "$(id -u)" == 0 && ( -f /.dockerenv || -f /etc/atm-rehearsal ) ]] || { echo "run inside the throwaway test container only"; exit 2; }
kit="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
repo="$(cd "$kit/../.." && pwd)"
scripts="$kit/scripts"
pass=0
fail=0
ok() { pass=$((pass + 1)); printf 'ok   %s\n' "$1"; }
bad() { fail=$((fail + 1)); printf 'FAIL %s\n' "$1"; [[ -n "${2:-}" ]] && sed 's/^/     | /' <<<"$2" | tail -15; }
check() { local name="$1"; shift; local out; if out="$("$@" 2>&1)"; then ok "$name"; else bad "$name" "$out"; fi; LAST="$out"; }
refuse() { local name="$1"; shift; local out; if out="$("$@" 2>&1)"; then bad "$name (was allowed)" "$out"; else ok "$name"; fi; }

T="$(mktemp -d)"
chmod 755 "$T"
export ATM_TEST=1 ATM_PREFIX="$T/root"
export ATM_PG_BIN="${ATM_PG_BIN:-/usr/local/bin}" ATM_PG_LIB="${ATM_PG_LIB:-/usr/local/lib}"
export ATM_PGSOCK="$T/sock" ATM_PGDATA="$T/data" ATM_DB_OSUSER=atmdb ATM_HEALTH_TIMEOUT=5
mkdir -p "$ATM_PREFIX"/{etc/atm/postgresql,etc/atm/secrets,var/backups/atm,opt/atm/releases} "$ATM_PGSOCK" "$ATM_PGDATA" "$T/shims" "$T/pglog"
chown atmdb:atmdb "$ATM_PGSOCK" "$ATM_PGDATA" "$T/pglog" "$ATM_PREFIX/var/backups/atm"
chmod 700 "$ATM_PGDATA" "$ATM_PREFIX/var/backups/atm"
# Shims for the service manager and the loopback health probes only.
cat >"$T/shims/systemctl" <<'EOF'
#!/bin/sh
echo "systemctl $*" >>"$CALLS"
EOF
cat >"$T/shims/curl" <<'EOF'
#!/bin/sh
case "$*" in *health/ready*) echo '{"status":"ready","checks":{"database":"ok","email":"ok"}}' ;; *) printf 200 ;; esac
EOF
chmod +x "$T/shims"/*
export CALLS="$T/calls.log" PATH="$T/shims:$PATH"

cleanup() {
  runuser -u atmdb -- "$ATM_PG_BIN/pg_ctl" -D "$ATM_PGDATA" -m fast stop >/dev/null 2>&1
  rm -rf "$T"
}
trap cleanup EXIT

# Committed configuration with only the paths moved into the sandbox.
sed -e "s#/var/lib/atm-postgres/17/data#$ATM_PGDATA#" -e "s#/etc/atm/postgresql#$ATM_PREFIX/etc/atm/postgresql#g" \
  -e "s#/run/atm-postgresql#$ATM_PGSOCK#" "$kit/postgresql/postgresql.conf" >"$ATM_PREFIX/etc/atm/postgresql/postgresql.conf"
cp "$kit/postgresql/pg_hba.conf" "$kit/postgresql/pg_ident.conf" "$kit/postgresql/roles.sql" "$ATM_PREFIX/etc/atm/postgresql/"
chgrp -R atmdb "$ATM_PREFIX/etc/atm/postgresql" "$ATM_PREFIX/etc/atm/secrets"
chmod 711 "$ATM_PREFIX/etc/atm"
chmod 750 "$ATM_PREFIX/etc/atm/postgresql" "$ATM_PREFIX/etc/atm/secrets"
chmod o+x "$ATM_PREFIX" "$ATM_PREFIX/etc"
chmod 640 "$ATM_PREFIX/etc/atm/postgresql"/*
openssl rand -hex 32 | tr -d '\n' >"$ATM_PREFIX/etc/atm/secrets/db-owner.password"
openssl rand -hex 32 | tr -d '\n' >"$ATM_PREFIX/etc/atm/secrets/db-app.password"
chgrp atmdb "$ATM_PREFIX/etc/atm/secrets"/*
chmod 640 "$ATM_PREFIX/etc/atm/secrets"/*
owner_pw="$(cat "$ATM_PREFIX/etc/atm/secrets/db-owner.password")"
app_pw="$(cat "$ATM_PREFIX/etc/atm/secrets/db-app.password")"

check "initdb (same options as setup-postgres.sh)" runuser -u atmdb -- "$ATM_PG_BIN/initdb" -D "$ATM_PGDATA" \
  --username=atmdb --auth-local=peer --auth-host=reject --encoding=UTF8 --locale=C.UTF-8 --data-checksums
check "postgres starts with the committed postgresql.conf and pg_hba.conf" runuser -u atmdb -- "$ATM_PG_BIN/pg_ctl" \
  -D "$ATM_PGDATA" -o "-c config_file=$ATM_PREFIX/etc/atm/postgresql/postgresql.conf" -l "$T/pglog/pg.log" -w start
# shellcheck source=../scripts/lib.sh
. "$scripts/lib.sh"
set +e
settings="$(atm_pg psql -d postgres -XAtc "select current_setting('listen_addresses') || ':' || current_setting('port') || ':' || current_setting('jit') || ':' || current_setting('max_connections') || ':' || current_setting('shared_buffers')")"
[[ "$settings" == "127.0.0.1:5433:off:40:256MB" ]] && ok "committed settings are live (listen, port, jit, connections, buffers)" || bad "live settings: $settings"

roles() { atm_pg psql -X -q -d postgres -v owner_password_file="$ATM_PREFIX/etc/atm/secrets/db-owner.password" \
  -v app_password_file="$ATM_PREFIX/etc/atm/secrets/db-app.password" -f "$ATM_PREFIX/etc/atm/postgresql/roles.sql"; }
check "roles.sql creates roles and database" roles
check "roles.sql is idempotent" roles

# ---- Empty database (first deploy) before any migration exists.
newest() { ls -t "$ATM_PREFIX"/var/backups/atm/atm-*-"$1".dump 2>/dev/null | head -1; }
refuse_because() { local name="$1" pattern="$2"; shift 2; local out; if out="$("$@" 2>&1)"; then bad "$name (was allowed)" "$out"; elif grep -qE "$pattern" <<<"$out"; then ok "$name"; else bad "$name (wrong reason)" "$out"; fi; }
check "empty database: backup --verify --allow-empty" "$scripts/backup.sh" --apply --verify --allow-empty --label=empty
grep -q 'genuinely empty database restored' <<<"$LAST" && ok "empty database: restore was proven, not skipped" || bad "empty restore proven" "$LAST"
empty_dump="$(newest empty)"
refuse_because "empty database: --verify alone still fails" "backup is empty" "$scripts/backup.sh" --apply --verify --label=empty-strict
refuse_because "empty dump: the default check rejects it" "backup is empty" "$scripts/verify-backup.sh" "$empty_dump" --apply
check "restore.sh returns to the proven empty state" "$scripts/restore.sh" "$empty_dump" --confirm=RESTORE_ATM_DATABASE --expect-empty --apply
if grep -q 'systemctl start' "$CALLS"; then bad "empty restore starts no service" "$(cat "$CALLS")"; else ok "empty restore starts no service"; fi
[[ "$(user_object_count atm)" == 0 ]] && ok "restored empty database has no user objects" || bad "restored empty database has objects"
atm_pg dropdb "$(atm_pg psql -d postgres -XAtc "select datname from pg_database where datname like 'atm_before_restore_%'")"
atm_pg psql -X -q -d atm -c "create type atm_probe as enum ('x')"
refuse_because "one stray type is not 'empty', even with --allow-empty" "backup is empty" "$scripts/backup.sh" --apply --verify --allow-empty --label=stray
refuse_because "stray type: --expect-empty rejects the dump" "expected an empty backup" "$scripts/verify-backup.sh" "$(newest stray)" --apply --expect-empty
atm_pg psql -X -q -d atm -c "drop type atm_probe"
atm_pg psql -X -q -d atm -c "create table atm_probe (id int)"
refuse_because "tables without migration history are rejected" "no migration history" "$scripts/backup.sh" --apply --verify --allow-empty --label=nohistory
atm_pg psql -X -q -d atm -c "drop table atm_probe"

tcp() { # role password sql...
  local role="$1" pw="$2"
  shift 2
  PGPASSWORD="$pw" "$ATM_PG_BIN/psql" -h 127.0.0.1 -p 5433 -U "$role" -d atm -X -v ON_ERROR_STOP=1 -q "$@"
}
check "prisma migration table created by atm_owner" tcp atm_owner "$owner_pw" -c 'CREATE TABLE "_prisma_migrations" (id VARCHAR(36) PRIMARY KEY, checksum VARCHAR(64) NOT NULL, finished_at TIMESTAMPTZ, migration_name VARCHAR(255) NOT NULL, logs TEXT, rolled_back_at TIMESTAMPTZ, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), applied_steps_count INTEGER NOT NULL DEFAULT 0)'
count=0
for dir in "$repo"/apps/api/prisma/migrations/*/; do
  name="$(basename "$dir")"
  if tcp atm_owner "$owner_pw" -f "$dir/migration.sql" >"$T/mig.log" 2>&1; then
    tcp atm_owner "$owner_pw" -c "INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, applied_steps_count) VALUES ('$(cat /proc/sys/kernel/random/uuid)', '$(sha256sum "$dir/migration.sql" | cut -c1-64)', now(), '$name', 1)"
    count=$((count + 1))
  else
    bad "migration $name as atm_owner" "$(cat "$T/mig.log")"
  fi
done
((count == 24)) && ok "all 24 migrations apply as the non-superuser owner role" || bad "applied $count of 24 migrations"
check "pg_trgm was created without superuser rights" bash -c "PGPASSWORD=$owner_pw $ATM_PG_BIN/psql -h 127.0.0.1 -p 5433 -U atm_owner -d atm -XAtc \"select extname from pg_extension where extname='pg_trgm'\" | grep -qx pg_trgm"
check "deploy's revoke on migration history" atm_pg psql -X -q -d atm -c 'REVOKE ALL ON TABLE public._prisma_migrations FROM atm_app'

check "app role can read and write data" tcp atm_app "$app_pw" -c "INSERT INTO \"KnowledgeTag\" (id, slug, name, \"updatedAt\") VALUES (gen_random_uuid(), 'atm-test-tag', 'Test', now()) ON CONFLICT DO NOTHING; SELECT count(*) FROM \"KnowledgeTag\"; DELETE FROM \"KnowledgeTag\" WHERE slug = 'atm-test-tag'"
refuse "app role cannot create tables" tcp atm_app "$app_pw" -c 'CREATE TABLE atm_probe (id int)'
refuse "app role cannot drop tables" tcp atm_app "$app_pw" -c 'DROP TABLE "KnowledgeTag"'
refuse "app role cannot alter tables" tcp atm_app "$app_pw" -c 'ALTER TABLE "KnowledgeTag" ADD COLUMN x int'
refuse "app role cannot read migration history" tcp atm_app "$app_pw" -c 'SELECT 1 FROM _prisma_migrations'
refuse "app role cannot connect to other databases" bash -c "PGPASSWORD=$app_pw $ATM_PG_BIN/psql -h 127.0.0.1 -p 5433 -U atm_app -d postgres -Xc 'select 1'"
refuse "wrong password is rejected" bash -c "PGPASSWORD=wrong $ATM_PG_BIN/psql -h 127.0.0.1 -p 5433 -U atm_app -d atm -Xc 'select 1'"
refuse "owner role is not a superuser" tcp atm_owner "$owner_pw" -c 'CREATE ROLE intruder SUPERUSER'

applied="$(applied_migrations | wc -l)"
[[ "$applied" == 24 ]] && ok "lib applied_migrations reads 24 names" || bad "applied_migrations returned $applied"
applied_migrations >"$T/applied.txt"
check "migration plan: nothing pending, nothing extra" bash -c "node '$scripts/migrations.mjs' plan '$repo/apps/api/prisma/migrations' '$T/applied.txt' | node -e 'let s=\"\";process.stdin.on(\"data\",d=>s+=d).on(\"end\",()=>{const p=JSON.parse(s);process.exit(p.pending.length||p.extra.length?1:0)})'"

# Backup and restore for real.
tcp atm_app "$app_pw" -c "INSERT INTO \"KnowledgeTag\" (id, slug, name, \"updatedAt\") VALUES (gen_random_uuid(), 'before-backup', 'Kept', now())"
check "backup.sh --apply --verify (as root, switching to atmdb)" "$scripts/backup.sh" --apply --verify --label=test
grep -q 'verified' <<<"$LAST" && ok "restore check ran in a scratch database" || bad "restore check ran" "$LAST"
dump="$(ls "$ATM_PREFIX"/var/backups/atm/atm-*-test.dump 2>/dev/null | head -1)"
[[ -n "$dump" && -f "$dump.sha256" ]] && ok "dump and checksum written" || bad "dump and checksum written"
scratch="$(atm_pg psql -d postgres -XAtc "select count(*) from pg_database where datname like 'atm_verify_%'")"
[[ "$scratch" == 0 ]] && ok "scratch database dropped" || bad "scratch database left behind"
backup_mode="$(stat -c %a "$dump")"
[[ "$backup_mode" == 600 ]] && ok "dump is mode 600" || bad "dump is mode $backup_mode"
cp "$dump" "$T/tampered.dump"
printf 'x' >>"$dump"
refuse "verify-backup rejects a tampered dump" "$scripts/verify-backup.sh" "$dump" --apply
cp "$T/tampered.dump" "$dump"
# Damage that a matching checksum would hide must still fail the restore.
resum() { (cd "$(dirname "$1")" && sha256sum "$(basename "$1")" >"$(basename "$1").sha256" && chown atmdb:atmdb "$(basename "$1")"*); }
bad_dump="$ATM_PREFIX/var/backups/atm/atm-20000101T000000Z-damaged.dump"
head -c "$(($(stat -c %s "$dump") / 2))" "$dump" >"$bad_dump"; resum "$bad_dump"
refuse "truncated dump with a valid checksum is rejected" "$scripts/verify-backup.sh" "$bad_dump" --apply
refuse "truncated dump is rejected with --expect-empty too" "$scripts/verify-backup.sh" "$bad_dump" --apply --expect-empty
: >"$bad_dump"; resum "$bad_dump"
refuse "zero-byte dump is rejected with --expect-empty" "$scripts/verify-backup.sh" "$bad_dump" --apply --expect-empty
rm -f "$bad_dump"
refuse "dump without a checksum file is rejected" bash -c "cp '$dump' '$bad_dump' && chown atmdb '$bad_dump' && '$scripts/verify-backup.sh' '$bad_dump' --apply"
rm -f "$bad_dump" "$bad_dump.sha256"
refuse_because "populated dump is rejected with --expect-empty" "expected an empty backup" "$scripts/verify-backup.sh" "$dump" --apply --expect-empty
refuse "restore.sh refuses a populated dump with --expect-empty" "$scripts/restore.sh" "$dump" --confirm=RESTORE_ATM_DATABASE --expect-empty --apply
check "populated database: --allow-empty changes nothing" "$scripts/backup.sh" --apply --verify --allow-empty --label=populated
grep -q '24 migrations restored' <<<"$LAST" && ok "populated database: full check ran (24 migrations)" || bad "full check ran" "$LAST"
left="$(atm_pg psql -d postgres -XAtc "select count(*) from pg_database where datname like 'atm_verify_%'")"
[[ "$left" == 0 ]] && ok "failed checks leave no scratch database" || bad "$left scratch databases left"

tcp atm_app "$app_pw" -c "INSERT INTO \"KnowledgeTag\" (id, slug, name, \"updatedAt\") VALUES (gen_random_uuid(), 'after-backup', 'Lost on restore', now())"
: >"$CALLS"
check "restore.sh --apply" "$scripts/restore.sh" "$dump" --confirm=RESTORE_ATM_DATABASE --apply
grep -q 'systemctl stop atm-admin.service atm-web.service atm-api.service' "$CALLS" && ok "restore stopped ATM services only" || bad "restore stopped ATM services only" "$(cat "$CALLS")"
if grep -v -E 'systemctl (stop|start|reset-failed) (atm-[a-z]+\.service ?)+$' "$CALLS" | grep -q .; then bad "restore touched only ATM units" "$(cat "$CALLS")"; else ok "restore touched only ATM units"; fi
rows="$(tcp atm_app "$app_pw" -XAtc "select string_agg(slug, ',' order by slug) from \"KnowledgeTag\" where slug in ('before-backup','after-backup')")"
[[ "$rows" == before-backup ]] && ok "restored data matches the backup" || bad "restored rows: $rows"
kept="$(atm_pg psql -d postgres -XAtc "select count(*) from pg_database where datname like 'atm_before_restore_%'")"
[[ "$kept" == 1 ]] && ok "previous database kept, not dropped" || bad "previous database not kept"
refuse "after restore the app role still cannot create tables" tcp atm_app "$app_pw" -c 'CREATE TABLE atm_probe (id int)'
refuse "after restore the app role still cannot read migration history" tcp atm_app "$app_pw" -c 'SELECT 1 FROM _prisma_migrations'
owner="$(atm_pg psql -d atm -XAtc "select tableowner from pg_tables where tablename='KnowledgeTag'")"
[[ "$owner" == atm_owner ]] && ok "restored objects owned by atm_owner" || bad "restored objects owned by $owner"

printf '\n%d passed, %d failed\n' "$pass" "$fail"
((fail == 0))
