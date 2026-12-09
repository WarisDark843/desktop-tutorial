#!/usr/bin/env bash
# Applies the migration to a throwaway local Postgres DB with a minimal Supabase auth stub,
# then checks RLS isolation between two users. Usage: database/tests/run.sh  (needs psql + local superuser)
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB=pricex_rls_test
psql -q -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f "$DIR/00_supabase_auth_stub.sql" -f "$DIR/../migrations/0001_init.sql" -f "$DIR/../migrations/0002_api_grants.sql" -f "$DIR/../migrations/0003_delete_account.sql" -f "$DIR/../migrations/0004_user_app_state.sql"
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
psql -q -v ON_ERROR_STOP=1 -d $DB -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a'; insert into user_app_state (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{}');" >/dev/null
[ "$(psql -At -d $DB -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b'; select count(*) from user_app_state;" | tail -1)" = 0 ] || { echo "FAIL: B sees A app state"; exit 1; }
if psql -q -d $DB -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000b'; insert into user_app_state (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{}') on conflict (user_id) do update set data='{\"x\":1}';" 2>/dev/null; then
  echo "FAIL: B wrote A app state"; exit 1; fi
if psql -q -d $DB -c "set role anon; select delete_my_account();" 2>/dev/null; then
  echo "FAIL: anon can call delete_my_account"; exit 1; fi
psql -q -v ON_ERROR_STOP=1 -d $DB -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000a'; select delete_my_account();" >/dev/null
[ "$(psql -At -d $DB -c "select count(*) from auth.users where id='00000000-0000-0000-0000-00000000000a'")" = 0 ] || { echo "FAIL: account not deleted"; exit 1; }
[ "$(psql -At -d $DB -c "select count(*) from auth.users")" = 1 ] || { echo "FAIL: other account touched"; exit 1; }
[ "$(psql -At -d $DB -c "select count(*) from price_alerts")" = 0 ] || { echo "FAIL: alerts not cascaded"; exit 1; }
echo "RLS checks passed"
