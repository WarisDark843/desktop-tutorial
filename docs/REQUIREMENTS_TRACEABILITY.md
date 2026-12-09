# Requirements traceability (spec v2.0 → code → tests → status)

Status legend:

- **Done**: works end to end in demo mode, with tests.
- **Demo**: works on labelled DEMO data; the live provider is pending.
- **Pending**: the code path or stub exists; it waits on credentials or an owner decision.
- **Partial**: part of the requirement is done; the note says what remains.
- **Not started**: no code yet.

| § | Requirement | Implementation | Tests | Status |
|---|---|---|---|---|
| 1 | Never invent data; distinguish verified, provider-reported, calculated, estimated and unavailable | Provenance badges (`components/ui.tsx#Badge`, `OfferCard`), DEMO banner, `isDemo` guard | `test_demo_dataset_flagged` | Done |
| 2 | Guest / registered / admin users | Guest browsing everywhere; `useGate` prompts sign-in; admin tooling not built | — | Partial (admin UI not started) |
| 2 | No checkout or payments | Buy Now redirects only | — | Done |
| 3 | 5 tabs: Home, Explore, Markets, Saved, Profile | `App.tsx` + `screens/*` | Web smoke run (Playwright) | Done |
| 3 | Loading, empty, offline, partial, permission and error states; no decorative controls | `StateView` used on every screen | Manual + screenshots | Done |
| 4 | Design tokens, dark green theme | `theme/tokens.ts` (exact hex values from the spec) | Visual | Done |
| 5 | Supabase auth: register, verify, resend, sign in, Google, reset, persistent session, sign out, delete with re-auth | `state/auth.tsx`, `AuthScreen`, `ProfileScreen`, `DELETE /v1/account` | API auth tests | Pending credentials (code complete) |
| 5 | RLS on user data | `0001_init.sql` | `database/tests/run.sh` | Done |
| 6 | Text search: SKU/MPN exact first, typos, synonyms | `domain/search.py`, `engine/core.ts` | Search tests (py + ts) | Done (demo catalog) |
| 6 | Image search with permission on demand, validation, EXIF strip, confidence | `ScanImageScreen`, `image_validation.py`, `/v1/scan/image` | `test_image_validation` | Pending vision provider |
| 6 | URL scan with SSRF protection | `url_safety.py`, `/v1/scan/url`, `ScanUrlScreen` | SSRF tests | Done (demo retailers) |
| 6 | Product/variant model, no merge on name similarity | Schema `products`, `product_variants`, `external_ids` | `test_variants_not_merged_by_display_name` | Done |
| 7 | Offer fields, separate conditions, exclusions, "best" rules, sorting, coverage disclosure | `ranking.py`, `rankGroup`, `ProductScreen` | Ranking tests (py + ts) | Demo |
| 8 | Currencies, original + converted shown, rate metadata, stale handling | `fx.py`, `engine/fx.ts`, `i18n/format.ts` | FX tests | Demo (FX adapter implemented) |
| 9 | Landed cost with labelled components; "cannot reliably estimate" | `landed_cost.py`, `core.ts#landedCost`, cost sheet | Landed-cost tests | Demo (rules are DEMO) |
| 10 | Resale valuation range, comparables, sample size, confidence, withhold | `valuation.py`, `ValuationScreen` | Valuation tests | Demo |
| 11 | History periods only with real data, gaps, stats with methodology | `history.py`, `PriceChart` | History tests | Demo |
| 11 | Alerts: target, % drop, back in stock; edit, pause, delete; cooldown, dedupe, logs, retry; contextual push | `alerts.py`, `workers/alert_worker.py`, `AlertEditorScreen`, `SavedScreen` | Alert + worker tests | Demo (push delivery pending) |
| 12 | AI analysis grounded in evidence, citations, confidence, report action | `analysis.py`, `AnalysisSection` | — | Partial: rule-based; LLM pending; report endpoint not started |
| 13 | Stock/company context separated from retail prices | `MarketsScreen`, `CompanyContext` | `test_markets_pending_not_faked` | Pending market data |
| 14 | Buy Now confirmation, allowlist, click tracking, affiliate disclosure | `OfferCard`, `/v1/redirect` | `test_redirect_logs_click` | Done (no affiliates) |
| 15 | Provider matrix, adapters, backoff and circuit breaker | `providers/*`, `docs/PROVIDER_MATRIX.md` | Frankfurter + pending tests | Done (framework) |
| 16 | Typed schemas, versioning, error format, request IDs, idempotency | `main.py` | API tests | Done (queues: worker skeleton) |
| 17 | Tables, numeric money, UTC, constraints | `0001_init.sql` | Migration applied on PG16 | Done |
| 18 | Security controls | See `SECURITY_THREAT_MODEL.md` | Security tests | Partial |
| 19 | Partial results, stale indicators, offline | Badges, `online` state, retries | — | Partial (offline cache is device storage only) |
| 20 | Externalised strings, locale formatting, RTL-ready, a11y labels, no colour-only meaning | `i18n/*`, a11y props, icon + text badges | — | Done (English only) |
| 21 | Analytics opt-in; admin dashboard | Opt-in toggle only | — | Not started (owner decision on tool) |
| 22 | Tests | 65 pytest, 9 TS engine tests, RLS script, web smoke | CI workflow | Partial (no device E2E yet) |
| 23 | Repo layout | As specified | — | Done |
| 24–25 | Phases and deliverables | See `DEVELOPMENT_STATUS.md` | — | Ongoing |
| 27 | Owner decisions | Listed in `DEVELOPMENT_STATUS.md` | — | Waiting on owner |
