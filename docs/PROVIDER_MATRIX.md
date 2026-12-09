# Provider evaluation matrix

No provider has been chosen, approved or paid for. Spec §2 says no paid subscription without owner approval, so every category below needs an **owner decision**. The candidates listed are examples to evaluate, not recommendations. Their coverage, pricing and terms must be verified against current provider documentation before signing up.

| Category | Status in code | Candidate types to evaluate | Must verify |
|---|---|---|---|
| Product catalog + shopping offers | `PendingShoppingOffers` stub; DEMO dataset | Retailer partner APIs, affiliate network product feeds, shopping-comparison APIs | Country and retailer coverage, exact-variant identifiers (GTIN/MPN), refresh rate, caching and redistribution rights, deep-link rules |
| Used marketplace (active + sold) | Pending stub; DEMO listings | Marketplace partner APIs that expose completed sales | Whether sold data is licensed, sample sizes per country |
| Exchange rates | `FrankfurterFx` implemented (free ECB reference rates, no key). Not reachable from the build sandbox, so it is tested with a mocked transport only | ECB/Frankfurter (daily), commercial intraday FX APIs | Update cadence, licence for display, rate type |
| Financial market data | `PendingMarketData` stub; UI shows "quote pending" | Licensed market-data APIs | Exchange coverage (NASDAQ, NYSE, KRX), delay requirements, redistribution and display licence |
| News | `PendingNews` stub | Licensed news APIs | Commercial display rights, attribution, caching |
| Vision (image identification) | `PendingVision` stub; uploads are validated and then discarded | Vision-capable LLM or product recognition API | Image retention and deletion terms, privacy, cost per call |
| LLM analysis | `PendingLlm`; a deterministic rule-based summary is active | Any LLM behind the `LlmProvider` interface with schema-validated output | Data retention, cost controls |
| Auth | Supabase Auth code complete; needs project credentials | Supabase | Free-tier limits, Google OAuth client setup |

## Fields to fill per candidate

- Coverage: countries, retailers and categories
- Exact-variant quality, freshness and historical depth
- Rate limits, quotas, pricing, free tier and overage behaviour
- Commercial-use, attribution, caching, redistribution, deep-link and affiliate restrictions
- SLA, support, versioning, pagination, error semantics and data-deletion terms
- Fallback provider, health score and integration status
