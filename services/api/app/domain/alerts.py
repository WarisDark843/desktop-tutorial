"""Price alert evaluation with cooldown and de-duplication (spec §11)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

ALERT_TYPES = {"price_target", "percent_drop", "back_in_stock"}
DEFAULT_COOLDOWN = timedelta(hours=12)


@dataclass
class Alert:
    id: str
    type: str
    variant_id: str
    currency: str
    target_price: Decimal | None = None
    percent: Decimal | None = None
    baseline_price: Decimal | None = None
    country: str | None = None
    retailer_id: str | None = None
    paused: bool = False
    last_fired_at: datetime | None = None
    last_fired_key: str | None = None
    cooldown: timedelta = DEFAULT_COOLDOWN


def validate(alert: Alert) -> list[str]:
    errs = []
    if alert.type not in ALERT_TYPES:
        errs.append("unknown alert type")
    if alert.type == "price_target" and (alert.target_price is None or alert.target_price <= 0):
        errs.append("target price must be positive")
    if alert.type == "percent_drop":
        if alert.percent is None or not (0 < alert.percent < 100):
            errs.append("percent must be between 0 and 100")
        if alert.baseline_price is None or alert.baseline_price <= 0:
            errs.append("baseline price required")
    return errs


def evaluate(alert: Alert, offer: dict, converted_price: Decimal | None, now: datetime) -> tuple[bool, str | None]:
    """Return (should_fire, dedupe_key). converted_price is in alert.currency."""
    if alert.paused or offer["variantId"] != alert.variant_id:
        return False, None
    if alert.country and offer["country"] != alert.country:
        return False, None
    if alert.retailer_id and offer["retailerId"] != alert.retailer_id:
        return False, None
    if offer.get("condition") != "new":
        return False, None
    hit = False
    if alert.type == "back_in_stock":
        hit = offer.get("availability") == "in_stock"
    elif converted_price is None or offer.get("availability") != "in_stock":
        return False, None
    elif alert.type == "price_target":
        hit = converted_price <= alert.target_price
    elif alert.type == "percent_drop":
        threshold = alert.baseline_price * (1 - alert.percent / 100)
        hit = converted_price <= threshold
    if not hit:
        return False, None
    key = f"{alert.id}:{offer['id']}:{offer['listedPrice']}:{offer.get('availability')}"
    if alert.last_fired_key == key:
        return False, None  # same condition already notified
    if alert.last_fired_at and now - alert.last_fired_at < alert.cooldown:
        return False, None
    return True, key
