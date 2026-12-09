"""Money helpers. Amounts are always Decimal (spec §17: never binary floating point)."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_EVEN

# ISO 4217 minor units for supported currencies (spec §8)
CURRENCY_PLACES: dict[str, int] = {
    "INR": 2, "USD": 2, "EUR": 2, "GBP": 2, "CNY": 2, "JPY": 0, "KRW": 0,
    "AUD": 2, "CAD": 2, "SGD": 2, "AED": 2, "CHF": 2,
}


class MoneyError(ValueError):
    pass


def parse_amount(value: str | int | Decimal) -> Decimal:
    if isinstance(value, float):
        raise MoneyError("float amounts are not accepted; pass a string or Decimal")
    try:
        d = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise MoneyError(f"invalid amount: {value!r}") from exc
    if not d.is_finite():
        raise MoneyError("amount must be finite")
    return d


def places_for(currency: str) -> int:
    code = currency.upper()
    if code not in CURRENCY_PLACES:
        raise MoneyError(f"unsupported currency: {currency}")
    return CURRENCY_PLACES[code]


def quantize(amount: Decimal, currency: str) -> Decimal:
    """Round to the currency's minor unit using banker's rounding."""
    q = Decimal(1).scaleb(-places_for(currency))
    return amount.quantize(q, rounding=ROUND_HALF_EVEN)
