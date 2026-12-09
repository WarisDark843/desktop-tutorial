"""DEMO provider backed by packages/shared/demo/demo-catalog.json.

Every record it returns is fictional and is tagged provider="demo". The API marks all
responses from this provider with `isDemo: true`; it must never be mixed with live data.
"""
from __future__ import annotations

import json
from datetime import datetime
from decimal import Decimal
from functools import cached_property
from pathlib import Path

from ..domain.fx import RateTable

DEFAULT_PATH = Path(__file__).resolve().parents[4] / "packages/shared/demo/demo-catalog.json"


class DemoProvider:
    name = "demo"
    is_demo = True

    def __init__(self, path: Path = DEFAULT_PATH):
        self.path = path

    @cached_property
    def data(self) -> dict:
        d = json.loads(self.path.read_text())
        assert d.get("isDemo") is True, "demo dataset must be flagged isDemo"
        return d

    @property
    def as_of(self) -> datetime:
        return datetime.fromisoformat(self.data["asOf"].replace("Z", "+00:00"))

    def products(self) -> list[dict]:
        return self.data["products"]

    def categories(self) -> list[dict]:
        return self.data["categories"]

    def product(self, pid: str) -> dict | None:
        return next((p for p in self.products() if p["id"] == pid), None)

    def offers_for_product(self, product_id: str) -> list[dict]:
        return [o for o in self.data["offers"] if o["productId"] == product_id]

    def offer(self, oid: str) -> dict | None:
        return next((o for o in self.data["offers"] if o["id"] == oid), None)

    def retailers(self) -> dict[str, dict]:
        return {r["id"]: r for r in self.data["retailers"]}

    def sellers(self) -> dict[str, dict]:
        return {s["id"]: s for s in self.data["sellers"]}

    def history(self, variant_id: str, retailer_id: str | None = None) -> list[dict]:
        return [h for h in self.data["priceHistory"] if h["variantId"] == variant_id
                and (retailer_id is None or h["retailerId"] == retailer_id)]

    def listings(self, variant_id: str) -> list[dict]:
        return [l for l in self.data["usedListings"] if l["variantId"] == variant_id]

    def duty_rule(self, destination: str, category_id: str) -> dict | None:
        return next((r for r in self.data["dutyRules"] if r["destination"] == destination and r["categoryId"] == category_id), None)

    def latest(self, base: str = "USD") -> RateTable:
        fx = self.data["fxRates"]
        return RateTable(fx["base"], {k: Decimal(v) for k, v in fx["rates"].items()}, "demo",
                         datetime.fromisoformat(fx["observedAt"].replace("Z", "+00:00")), fx["rateType"], is_live=False)
