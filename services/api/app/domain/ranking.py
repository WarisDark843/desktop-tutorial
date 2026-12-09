"""Offer comparison rules (spec §7).

- new / refurbished / used are ranked in separate groups, never mixed.
- uncertain matches, unavailable offers, flagged sellers and stale data are excluded
  from the top ranking and carried with explicit flags.
- an offer is only called "best" when price, shipping, availability, seller trust and
  freshness are all known; otherwise it is "lowest listed price" with the reasons.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from decimal import Decimal

MIN_MATCH_CONFIDENCE = 0.85
STALE_AFTER = timedelta(hours=72)
SORT_KEYS = {"converted_price", "local_price", "landed_cost", "retailer", "condition", "freshness"}


@dataclass
class RankedOffer:
    offer: dict
    converted: Decimal | None
    landed: Decimal | None = None
    flags: list[str] = field(default_factory=list)
    eligible: bool = True
    rank: int | None = None
    label: str | None = None
    reason: str | None = None


def offer_flags(offer: dict, seller_trust: str | None, now: datetime) -> list[str]:
    flags = []
    if offer.get("matchConfidence", 0) < MIN_MATCH_CONFIDENCE:
        flags.append("uncertain_match")
    if offer.get("availability") == "out_of_stock":
        flags.append("unavailable")
    elif offer.get("availability") != "in_stock":
        flags.append("availability_unverified")
    if seller_trust == "flagged":
        flags.append("suspicious_seller")
    elif seller_trust == "unknown":
        flags.append("seller_trust_unknown")
    checked = datetime.fromisoformat(offer["lastCheckedAt"].replace("Z", "+00:00"))
    if now - checked > STALE_AFTER:
        flags.append("stale")
    if (offer.get("shipping") or {}).get("amount") is None:
        flags.append("shipping_unknown")
    return flags


EXCLUDING = {"uncertain_match", "unavailable", "suspicious_seller", "stale"}


def rank_offers(items: list[RankedOffer], sort: str = "converted_price", now: datetime | None = None) -> dict[str, list[RankedOffer]]:
    if sort not in SORT_KEYS:
        raise ValueError(f"unsupported sort: {sort}")
    groups: dict[str, list[RankedOffer]] = {"new": [], "refurbished": [], "used": []}
    for it in items:
        it.eligible = not (set(it.flags) & EXCLUDING) and it.converted is not None
        groups.setdefault(it.offer["condition"], []).append(it)

    def key(it: RankedOffer):
        o = it.offer
        if sort == "local_price":
            return (o["currency"], Decimal(o["listedPrice"]))
        if sort == "landed_cost":
            return (it.landed is None, it.landed or Decimal(0))
        if sort == "retailer":
            return (o["retailerId"],)
        if sort == "condition":
            return (o["condition"],)
        if sort == "freshness":
            return (-datetime.fromisoformat(o["lastCheckedAt"].replace("Z", "+00:00")).timestamp(),)
        return (it.converted is None, it.converted or Decimal(0))

    for cond, lst in groups.items():
        lst.sort(key=lambda it: (not it.eligible, key(it)))
        r = 0
        for it in lst:
            if it.eligible:
                r += 1
                it.rank = r
        top = next((it for it in lst if it.eligible), None)
        if top and sort in ("converted_price", "landed_cost"):
            unknowns = [f for f in top.flags if f in ("shipping_unknown", "seller_trust_unknown", "availability_unverified")]
            if not unknowns:
                top.label = "best_value"
                top.reason = (f"Lowest {'estimated delivered' if sort == 'landed_cost' else 'converted'} price among eligible "
                              f"{cond} offers; in stock, fresh data, shipping known, seller not flagged.")
            else:
                top.label = "lowest_listed"
                top.reason = ("Lowest price among eligible offers, but not called 'best' because: "
                              + ", ".join(u.replace("_", " ") for u in unknowns) + ".")
        for it in lst:
            if not it.eligible:
                it.reason = "Excluded from ranking: " + ", ".join(f.replace("_", " ") for f in it.flags if f in EXCLUDING) \
                    if set(it.flags) & EXCLUDING else "Excluded: no exchange rate for conversion"
    return groups
