#!/usr/bin/env bash
# Applies the migration to a throwaway local Postgres DB with a minimal Supabase auth stub,
# then checks RLS isolation between two users. Usage: database/tests/run.sh  (needs psql + local superuser)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB=pricex_rls_test
psql -q -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f "$DIR/00_supabase_auth_stub.sql" -f "$DIR/../migrations/0001_init.sql" -f "$DIR/../migrations/0002_api_grants.sql"
out=$(psql -At -d $DB -f "$DIR/rls_check.sql")
echo "$out"
grep -q "B sees alerts: 0" <<<"$out" && grep -q "A sees alerts: 1" <<<"$out"
if psql -q -d $DB -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b'; insert into price_alerts (user_id,variant_id,type,currency) values ('00000000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222','back_in_stock','USD');" 2>/dev/null; then
  echo "FAIL: user B inserted a row for user A"; exit 1; fi
if psql -q -d $DB -c "set role authenticated; select * from audit_logs limit 1;" 2>/dev/null; then
  echo "FAIL: users can read audit_logs"; exit 1; fi
if psql -q -d $DB -c "set role anon; select * from price_alerts limit 1;" 2>/dev/null; then
  echo "FAIL: anon can read price_alerts"; exit 1; fi
psql -q -v ON_ERROR_STOP=1 -d $DB -c "set role anon; select count(*) from products;" >/dev/null
echo "RLS checks passed"
