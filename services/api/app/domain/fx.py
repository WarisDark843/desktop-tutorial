"""Currency conversion that never overwrites the source amount (spec §8)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from .money import parse_amount, quantize, places_for, MoneyError

STALE_AFTER = timedelta(hours=26)  # ECB-style daily rates are stale after ~1 business day


@dataclass(frozen=True)
class RateTable:
    base: str
    rates: dict[str, Decimal]  # quote units per 1 base
    provider: str
    observed_at: datetime
    rate_type: str
    is_live: bool

    def rate(self, frm: str, to: str) -> Decimal | None:
        frm, to = frm.upper(), to.upper()
        if frm == to:
            return Decimal(1)
        rf = Decimal(1) if frm == self.base else self.rates.get(frm)
        rt = Decimal(1) if to == self.base else self.rates.get(to)
        if rf is None or rt is None or rf == 0:
            return None
        return rt / rf


@dataclass(frozen=True)
class Conversion:
    source_amount: Decimal
    source_currency: str
    amount: Decimal | None
    currency: str
    rate: Decimal | None
    provider: str
    rate_observed_at: datetime
    is_estimate: bool
    is_stale: bool
    unavailable_reason: str | None = None


def convert(amount: str | Decimal, frm: str, to: str, table: RateTable, now: datetime | None = None) -> Conversion:
    now = now or datetime.now(timezone.utc)
    src = parse_amount(amount)
    stale = now - table.observed_at > STALE_AFTER
    try:
        places_for(to)
        places_for(frm)
    except MoneyError as e:
        return Conversion(src, frm, None, to, None, table.provider, table.observed_at, True, stale, str(e))
    r = table.rate(frm, to)
    if r is None:
        return Conversion(src, frm, None, to, None, table.provider, table.observed_at, True, stale,
                          f"No exchange rate available for {frm}->{to}")
    return Conversion(
        source_amount=src, source_currency=frm.upper(), amount=quantize(src * r, to), currency=to.upper(),
        rate=r, provider=table.provider, rate_observed_at=table.observed_at,
        # converted amounts are estimates whenever the rate is not live or is stale
        is_estimate=frm.upper() != to.upper() and ((not table.is_live) or stale), is_stale=stale,
    )
