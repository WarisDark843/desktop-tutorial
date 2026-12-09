-- PRICEX initial schema (spec §17). PostgreSQL 15+ / Supabase.
-- Money: numeric. Time: timestamptz (UTC). Codes: ISO 3166-1 alpha-2 / ISO 4217.
-- Apply with: supabase db push   (or psql -f)

create extension if not exists pgcrypto;

-- ---------- reference ----------
create table countries (code char(2) primary key, name text not null, default_currency char(3) not null, supported boolean not null default false);
create table currencies (code char(3) primary key, minor_units smallint not null check (minor_units between 0 and 4));
create table exchange_rates (
  id bigserial primary key,
  base char(3) not null references currencies, quote char(3) not null references currencies,
  rate numeric(24,10) not null check (rate > 0),
  provider text not null, rate_type text not null, observed_at timestamptz not null, created_at timestamptz not null default now(),
  unique (provider, base, quote, observed_at)
);
create index on exchange_rates (base, quote, observed_at desc);

-- ---------- users ----------
create table user_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table user_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  home_country char(2) references countries, display_currency char(3) references currencies,
  language text not null default 'en', shipping_destination char(2) references countries,
  notifications_enabled boolean not null default false, analytics_opt_in boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------- catalog ----------
create table categories (id text primary key, parent_id text references categories, name text not null, hs_code text);
create table brands (id uuid primary key default gen_random_uuid(), name text not null unique);
create table products (
  id uuid primary key default gen_random_uuid(), brand_id uuid references brands, category_id text references categories,
  name text not null, model_number text, generation text, release_date date, successor_id uuid references products,
  provenance jsonb not null default '{}', confidence numeric(4,3), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
  sku text, mpn text, gtin text, attributes jsonb not null default '{}', -- colour,size,storage,ram,region,connectivity,generation,bundle
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (product_id, sku)
);
create unique index product_variants_gtin_uq on product_variants (gtin) where gtin is not null;
create table product_specifications (product_id uuid references products on delete cascade, key text, value text, source text, primary key (product_id, key, source));
create table product_images (id uuid primary key default gen_random_uuid(), product_id uuid references products on delete cascade, url text not null, source text, licence text);
create table product_aliases (product_id uuid references products on delete cascade, alias text not null, source text, primary key (product_id, alias));
create table provider_sources (id text primary key, category text not null, status text not null check (status in ('LIVE','PENDING','DEMO','DISABLED')), notes text);
create table external_ids ( -- provider ids kept separate with namespace (spec §17)
  provider text not null references provider_sources, external_id text not null, entity text not null, entity_id uuid not null,
  primary key (provider, entity, external_id)
);

-- ---------- offers ----------
create table retailers (id uuid primary key default gen_random_uuid(), name text not null, country char(2) references countries, domain text not null unique, is_marketplace boolean not null default false, affiliate_program text);
create table sellers (id uuid primary key default gen_random_uuid(), retailer_id uuid not null references retailers, name text not null, trust text not null default 'unknown' check (trust in ('verified','unknown','flagged')));
create table offers (
  id uuid primary key default gen_random_uuid(), variant_id uuid not null references product_variants, retailer_id uuid not null references retailers, seller_id uuid references sellers,
  country char(2) not null references countries, currency char(3) not null references currencies,
  listed_price numeric(18,4) not null check (listed_price >= 0), original_price numeric(18,4),
  condition text not null check (condition in ('new','refurbished','used')),
  availability text not null check (availability in ('in_stock','out_of_stock','unknown')),
  shipping_amount numeric(18,4), shipping_destination char(2), warranty text, returns text,
  match_confidence numeric(4,3) not null check (match_confidence between 0 and 1),
  source_url text not null, provider text not null references provider_sources, idempotency_key text not null unique,
  last_checked_at timestamptz not null, ingested_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on offers (variant_id, condition);
create table offer_observations (
  id bigserial primary key, offer_id uuid not null references offers on delete cascade, price numeric(18,4) not null, currency char(3) not null,
  availability text not null, observed_at timestamptz not null, source text not null, unique (offer_id, observed_at)
);
create table price_history (
  id bigserial primary key, variant_id uuid not null references product_variants, retailer_id uuid references retailers,
  condition text not null, price numeric(18,4) not null, currency char(3) not null references currencies,
  stock text not null, source text not null, observed_at timestamptz not null, unique (variant_id, retailer_id, condition, observed_at, source)
);
create index on price_history (variant_id, retailer_id, observed_at desc);

-- ---------- used / valuation ----------
create table used_listings (
  id uuid primary key default gen_random_uuid(), variant_id uuid not null references product_variants, condition text not null,
  kind text not null check (kind in ('active_asking','completed_sale')), price numeric(18,4) not null, currency char(3) not null,
  country char(2) not null, age_months int, accessories boolean, box boolean, url text, source text not null, observed_at timestamptz not null,
  unique (source, url)
);
create table valuations (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, variant_id uuid not null references product_variants,
  inputs jsonb not null, low numeric(18,4), typical numeric(18,4), high numeric(18,4), currency char(3) not null, confidence text not null,
  sample_size int not null, created_at timestamptz not null default now()
);
create table valuation_comparables (valuation_id uuid references valuations on delete cascade, used_listing_id uuid references used_listings, adjusted_price numeric(18,4), primary key (valuation_id, used_listing_id));

-- ---------- market / AI ----------
create table companies (ticker text primary key, name text not null, exchange text not null, currency char(3) not null);
create table stock_quotes (ticker text references companies, price numeric(18,4) not null, currency char(3) not null, market_state text, delay_seconds int, provider text not null, observed_at timestamptz not null, primary key (ticker, provider, observed_at));
create table company_product_links (ticker text references companies, category_id text references categories, relation text not null, source text, primary key (ticker, category_id, relation));
create table market_news (id uuid primary key default gen_random_uuid(), title text not null, url text not null unique, publisher text not null, published_at timestamptz not null, provider text not null, tickers text[]);
create table analysis_reports (id uuid primary key default gen_random_uuid(), product_id uuid references products, display_currency char(3) not null, engine text not null, data_version text not null, body jsonb not null, created_at timestamptz not null default now(), expires_at timestamptz not null);

-- ---------- user-owned ----------
create table watchlists (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, name text not null default 'Watchlist', created_at timestamptz not null default now());
create table watchlist_items (watchlist_id uuid references watchlists on delete cascade, user_id uuid not null references auth.users on delete cascade, product_id uuid references products, variant_id uuid references product_variants, added_at timestamptz not null default now(), primary key (watchlist_id, product_id));
create table price_alerts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, variant_id uuid not null references product_variants,
  type text not null check (type in ('price_target','percent_drop','back_in_stock')), currency char(3) not null,
  target_price numeric(18,4) check (target_price > 0), percent numeric(5,2) check (percent > 0 and percent < 100), baseline_price numeric(18,4),
  country char(2), retailer_id uuid references retailers, paused boolean not null default false,
  last_fired_at timestamptz, last_fired_key text, cooldown interval not null default interval '12 hours',
  idempotency_key text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create unique index price_alerts_active_uq on price_alerts (user_id, variant_id, type) where not paused;
create table notification_logs (id bigserial primary key, alert_id uuid references price_alerts on delete cascade, user_id uuid not null references auth.users on delete cascade, dedupe_key text not null, status text not null, attempts int not null, error text, created_at timestamptz not null default now(), unique (alert_id, dedupe_key));

-- ---------- ops ----------
create table affiliate_clicks (click_id uuid primary key default gen_random_uuid(), offer_id uuid references offers, user_id uuid references auth.users on delete set null, campaign jsonb, created_at timestamptz not null default now());
create table provider_jobs (id uuid primary key default gen_random_uuid(), provider text not null, kind text not null, idempotency_key text not null unique, status text not null, attempts int not null default 0, started_at timestamptz, finished_at timestamptz, error text);
create table provider_logs (id bigserial primary key, provider text not null, event text not null, latency_ms int, quota_remaining int, created_at timestamptz not null default now());
create table audit_logs (id bigserial primary key, actor uuid, action text not null, entity text not null, entity_id text, reason text, previous_value jsonb, new_value jsonb, created_at timestamptz not null default now());
create table user_data_requests (id uuid primary key default gen_random_uuid(), user_id uuid, kind text not null check (kind in ('export','delete')), status text not null, created_at timestamptz not null default now(), completed_at timestamptz);
create table admin_roles (user_id uuid primary key references auth.users on delete cascade, role text not null check (role in ('operator','admin')));

-- ---------- row-level security ----------
alter table user_profiles enable row level security;
alter table user_preferences enable row level security;
alter table watchlists enable row level security;
alter table watchlist_items enable row level security;
alter table price_alerts enable row level security;
alter table notification_logs enable row level security;
alter table valuations enable row level security;
alter table affiliate_clicks enable row level security;
alter table user_data_requests enable row level security;
alter table audit_logs enable row level security;
alter table admin_roles enable row level security;
alter table provider_jobs enable row level security;
alter table provider_logs enable row level security;

create policy own_profile on user_profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_prefs on user_preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_watchlists on watchlists for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_watchlist_items on watchlist_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_alerts on price_alerts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_notification_logs_read on notification_logs for select using (auth.uid() = user_id);
create policy own_valuations on valuations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_data_requests_read on user_data_requests for select using (auth.uid() = user_id);
create policy own_data_requests_insert on user_data_requests for insert with check (auth.uid() = user_id);
alter table valuation_comparables enable row level security;
create policy own_valuation_comparables on valuation_comparables for select using (exists (select 1 from valuations v where v.id = valuation_id and v.user_id = auth.uid()));
-- affiliate_clicks, audit_logs, admin_roles, provider_*: no policies => only the service role (server) can access.

-- public read-only catalog data
do $$ declare t text; begin
  foreach t in array array['countries','currencies','exchange_rates','categories','brands','products','product_variants','product_specifications',
    'product_images','product_aliases','retailers','sellers','offers','offer_observations','price_history','used_listings','companies',
    'stock_quotes','company_product_links','market_news','analysis_reports','provider_sources','external_ids'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy public_read on %I for select using (true)', t);
  end loop;
end $$;
