-- PRICEX: per-user app state sync (watchlist, saved comparisons, alerts, preferences).
-- Used while the catalog is DEMO data whose ids are not catalog uuids; the normalized
-- watchlists/price_alerts tables take over once a live catalog provider is connected.
create table if not exists user_app_state (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  constraint user_app_state_size check (pg_column_size(data) < 200000)
);
alter table user_app_state enable row level security;
create policy own_app_state on user_app_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on user_app_state to authenticated;
grant all on user_app_state to service_role;
