-- PRICEX: Data API grants (Supabase). The project does not auto-grant new tables,
-- so access is explicit. RLS (0001) still decides which rows each role sees.

-- Public catalog: read-only for everyone.
do $$ declare t text; begin
  foreach t in array array['countries','currencies','exchange_rates','categories','brands','products','product_variants','product_specifications',
    'product_images','product_aliases','retailers','sellers','offers','offer_observations','price_history','used_listings','companies',
    'stock_quotes','company_product_links','market_news','analysis_reports','provider_sources','external_ids'] loop
    execute format('grant select on %I to anon, authenticated', t);
  end loop;
end $$;

-- Signed-in users: their own rows only (enforced by RLS policies in 0001).
grant select, insert, update, delete on user_profiles, user_preferences, watchlists, watchlist_items, price_alerts, valuations to authenticated;
grant select on notification_logs, valuation_comparables to authenticated;
grant select, insert on user_data_requests to authenticated;

-- Ops tables (affiliate_clicks, audit_logs, admin_roles, provider_jobs, provider_logs): no grants => server (service role) only.

-- Server (service role) needs full access; it bypasses RLS by design and its key never leaves the server.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
