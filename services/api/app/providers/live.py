"""Live adapters. Each one is either a working free/no-key integration or a documented PENDING stub.

Status (see docs/PROVIDER_MATRIX.md):
- FrankfurterFx: implemented (free ECB reference rates, no key). Not reachable from the build sandbox,
  so it is integration-tested with a mocked transport only.
- All shopping/offer, used-market, market-data, news, vision and LLM adapters: PENDING owner approval
  and credentials (spec §15 "If credentials are absent, build a documented adapter stub").
"""
from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

import httpx

from ..domain.fx import RateTable
from .base import ProviderPending
from .resilience import CircuitBreaker


class FrankfurterFx:
    name = "frankfurter (ECB reference rates)"
    BASE_URL = "https://api.frankfurter.app"

    def __init__(self, client: httpx.Client | None = None):
        self.client = client or httpx.Client(timeout=5.0, follow_redirects=False)
        self.breaker = CircuitBreaker("frankfurter")

    def latest(self, base: str = "USD") -> RateTable:
        def call():
            r = self.client.get(f"{self.BASE_URL}/latest", params={"from": base})
            r.raise_for_status()
            if len(r.content) > 100_000:
                raise ValueError("response too large")
            return r.json()
        body = self.breaker.call(call)
        # ECB publishes ~16:00 CET on business days; the date has no time component
        observed = datetime.fromisoformat(body["date"]).replace(hour=14, tzinfo=timezone.utc)
        rates = {k: Decimal(str(v)) for k, v in body["rates"].items()}
        return RateTable(body["base"], rates, self.name, observed, "ECB reference (daily)", is_live=True)


class _Pending:
    name = "pending"
    reason = "credentials not configured and provider not yet approved by owner"

    def __getattr__(self, item):
        def stub(*a, **k):
            raise ProviderPending(self.name, self.reason)
        return stub


class PendingShoppingOffers(_Pending):
    name = "shopping-offers (e.g. retailer/affiliate feed APIs)"


class PendingUsedMarket(_Pending):
    name = "used-marketplace listings"


class PendingMarketData(_Pending):
    name = "financial market data"


class PendingNews(_Pending):
    name = "news"


class PendingVision(_Pending):
    name = "vision recognition"


class PendingLlm(_Pending):
    name = "LLM analysis"
