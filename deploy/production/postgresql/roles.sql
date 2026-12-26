-- ATM database roles. Run by scripts/setup-postgres.sh as the instance
-- superuser (atmdb) in the ATM instance only. Passwords are read from
-- root-provided files so they never appear on a command line:
--   psql -v owner_password_file=... -v app_password_file=... -f roles.sql
-- Idempotent: safe to run again, never drops anything.
\set ON_ERROR_STOP on
\set owner_password `cat :'owner_password_file'`
\set app_password `cat :'app_password_file'`

SELECT format('CREATE ROLE atm_owner LOGIN PASSWORD %L', :'owner_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'atm_owner') \gexec
SELECT format('CREATE ROLE atm_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'atm_app') \gexec
SELECT format('ALTER ROLE atm_owner WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 10 PASSWORD %L', :'owner_password') \gexec
SELECT format('ALTER ROLE atm_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 30 PASSWORD %L', :'app_password') \gexec

SELECT 'CREATE DATABASE atm OWNER atm_owner ENCODING ''UTF8'' LC_COLLATE ''C.UTF-8'' LC_CTYPE ''C.UTF-8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'atm') \gexec

REVOKE ALL ON DATABASE atm FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE atm TO atm_app;
GRANT ALL ON DATABASE atm TO atm_owner;

\connect atm
-- pg_trgm is a trusted extension: the migration "202611170001_discovery"
-- creates it as atm_owner without superuser rights.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO atm_owner;
GRANT USAGE ON SCHEMA public TO atm_app;
-- Tables, sequences and functions created later by atm_owner (migrations)
-- are usable by the application role for data changes only, never DDL.
ALTER DEFAULT PRIVILEGES FOR ROLE atm_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO atm_app;
ALTER DEFAULT PRIVILEGES FOR ROLE atm_owner IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO atm_app;
ALTER DEFAULT PRIVILEGES FOR ROLE atm_owner IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO atm_app;
ALTER DEFAULT PRIVILEGES FOR ROLE atm_owner IN SCHEMA public
  GRANT USAGE ON TYPES TO atm_app;
-- Objects that already exist (re-run after migrations).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO atm_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO atm_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO atm_app;
-- The application never reads or changes migration history.
SELECT 'REVOKE ALL ON TABLE public._prisma_migrations FROM atm_app'
WHERE to_regclass('public._prisma_migrations') IS NOT NULL \gexec
