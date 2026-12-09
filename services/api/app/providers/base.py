"""Provider adapter contracts (spec §15). Core logic depends only on these interfaces."""
from __future__ import annotations

from typing import Protocol

from ..domain.fx import RateTable


class ProviderPending(RuntimeError):
    """Raised by adapter stubs whose credentials/approval are not configured."""

    def __init__(self, provider: str, reason: str = "credentials not configured"):
        super().__init__(f"{provider}: PENDING ({reason})")
        self.provider = provider
        self.reason = reason


class ProviderUnavailable(RuntimeError):
    pass


class CatalogProvider(Protocol):
    name: str
    is_demo: bool
    def products(self) -> list[dict]: ...
    def categories(self) -> list[dict]: ...


class OfferProvider(Protocol):
    name: str
    is_demo: bool
    def offers_for_product(self, product_id: str) -> list[dict]: ...


class FxProvider(Protocol):
    name: str
    def latest(self, base: str = "USD") -> RateTable: ...


class MarketDataProvider(Protocol):
    name: str
    def quote(self, ticker: str) -> dict: ...


class NewsProvider(Protocol):
    name: str
    def headlines(self, topic: str) -> list[dict]: ...


class VisionProvider(Protocol):
    name: str
    def identify(self, image: bytes) -> list[dict]: ...


class LlmProvider(Protocol):
    name: str
    def analyse(self, evidence_pack: dict, schema: dict) -> dict: ...


class UsedMarketProvider(Protocol):
    name: str
    def listings(self, variant_id: str) -> list[dict]: ...
