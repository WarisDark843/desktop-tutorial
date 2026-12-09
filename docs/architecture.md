# PRICEX architecture

```
 ┌────────────── Android app (Expo / React Native / TS) ──────────────┐
 │ Screens ─► state (AppState, Auth) ─► PricexApi interface            │
 │                                     ├─ HttpApi  ──────────────┐     │
 │                                     └─ DemoApi (offline DEMO) │     │
 └────────────────────────────────────────────────────────────────│────┘
                     Supabase Auth (PKCE, Google OAuth)            │ HTTPS, Bearer JWT
                                 │                                 ▼
 ┌───────────── FastAPI /v1 (services/api) ─────────────────────────────┐
 │ middleware: request-id, rate limit, error envelope, CORS             │
 │ routes: meta, search, products, offers, landed-cost, fx, history,    │
 │         valuation, analysis, scan/url, scan/image, markets, redirect,│
 │         alerts (auth), account (auth)                                │
 │ domain/: money, fx, ranking, landed_cost, history, valuation,        │
 │          alerts, search, url_safety, image_validation, analysis      │
 │ providers/: base contracts · demo · FrankfurterFx · PENDING stubs    │
 │             resilience (retry + backoff + jitter, circuit breaker)   │
 └───────────────┬──────────────────────────────────────────────────────┘
                 │ SQL (service role)               ▲ queue / cron
                 ▼                                  │
      PostgreSQL / Supabase (RLS)        services/workers (alerts, refresh, analysis)
```

## Key decisions

- **Business logic lives in `services/api/app/domain`.** The mobile app ports the same rules to `apps/mobile/src/engine` only so the demo build works offline and in the browser preview. Parity tests use the same expected values on both sides: the conversion test expects 59233.15 and the landed-cost test expects 16425.96.
- **Money is always decimal.** Python uses `Decimal` and TypeScript uses BigInt fixed-point. Floats are used only for chart pixel positions.
- **Demo isolation.** `DemoApi` and `DemoProvider` refuse any dataset that isn't flagged `isDemo`. Every demo screen shows a DEMO banner or badge. In live mode the API returns `503 provider_pending` and never falls back to demo data.
- **Provider adapters.** Core code depends only on the protocols in `providers/base.py`, so a provider can be swapped without touching ranking, FX or valuation.
- **Account deletion** runs server-side with the service-role key. The key is never in the app. The user re-authenticates with their password first.
- **Push notifications.** Permission is requested only after the first alert is created. Delivery uses the worker with an Expo Push notifier (to be wired in once credentials exist).

## Caching TTLs (planned per data type)

| Data | TTL |
|---|---|
| FX (ECB daily) | 6 h, marked stale after 26 h |
| Offers | 15 min to 6 h, depending on provider terms; stale after 72 h |
| Stock quotes | Provider delay; always labelled as delayed |
| AI analyses | Keyed by data version; invalidated when offers change |

## Account deletion and retention

1. The user re-authenticates.
2. `DELETE /v1/account` cascades the user-owned rows: profile, preferences, watchlists, alerts, valuations and notification logs.
3. `affiliate_clicks.user_id` is set to NULL (anonymised).
4. A `user_data_requests` row is kept as the audit record.
5. Supabase Admin `deleteUser` is called.

Legal retention periods are an owner decision (spec §27).
