"""International landed-cost estimate (spec §9).

Each component is labelled confirmed / provider_reported / calculated / estimated.
If any required input is unknown the result is `cannot_estimate` with reasons,
never a falsely precise total. Not legal or customs advice.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal

from .fx import RateTable, convert
from .money import parse_amount, quantize

DISCLAIMER = ("Estimate only. Not legal, tax or customs advice. Duties and taxes are decided by customs "
              "at import and may differ.")


@dataclass
class Component:
    key: str
    label: str
    amount: Decimal | None
    currency: str
    status: str  # confirmed | provider_reported | calculated | estimated | unknown
    payable: str  # retailer_collected | on_delivery | n/a
    note: str | None = None


@dataclass
class LandedCost:
    status: str  # estimated | cannot_estimate | domestic
    total: Decimal | None
    currency: str
    components: list[Component] = field(default_factory=list)
    assumptions: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    rule_source: str | None = None
    rule_date: str | None = None
    disclaimer: str = DISCLAIMER


def estimate(*, item_price: str, item_currency: str, origin: str, destination: str, display_currency: str,
             shipping: str | None, shipping_status: str, duty_rule: dict | None, rates: RateTable,
             payment_fx_fee_rate: str | None = None) -> LandedCost:
    comps: list[Component] = []
    missing: list[str] = []
    assumptions = [f"Shipping from {origin} to {destination}", "Declared value equals listed item price",
                   f"Converted to {display_currency} using {rates.provider} rates ({rates.rate_type})"]

    def conv(amount: Decimal, cur: str) -> Decimal | None:
        c = convert(amount, cur, display_currency, rates)
        return c.amount

    item = conv(parse_amount(item_price), item_currency)
    if item is None:
        missing.append("exchange rate for item currency")
    comps.append(Component("item", "Item price", item, display_currency, "provider_reported", "retailer_collected"))

    if origin == destination:
        ship = conv(parse_amount(shipping), item_currency) if shipping is not None else None
        if shipping is None:
            missing.append("domestic shipping amount")
        comps.append(Component("shipping", "Shipping", ship, display_currency, shipping_status if shipping is not None else "unknown", "retailer_collected"))
        status = "domestic" if not missing else "cannot_estimate"
        total = None if missing else quantize(sum((c.amount for c in comps if c.amount is not None), Decimal(0)), display_currency)
        return LandedCost(status, total, display_currency, comps, assumptions, missing)

    ship = conv(parse_amount(shipping), item_currency) if shipping is not None else None
    if ship is None:
        missing.append("international shipping amount")
    comps.append(Component("shipping", "International shipping", ship, display_currency,
                           shipping_status if ship is not None else "unknown", "retailer_collected"))

    if duty_rule is None:
        missing.append(f"duty/tax rule for {destination} and this category")
    else:
        if item is not None and ship is not None:
            customs_value = item + ship  # CIF-style assumption
            assumptions.append("Customs value assumed = item + shipping (CIF); insurance not included")
            duty = quantize(customs_value * Decimal(duty_rule["dutyRate"]), display_currency)
            comps.append(Component("duty", "Import duty", duty, display_currency, "estimated", "on_delivery",
                                   f"{Decimal(duty_rule['dutyRate']) * 100:.1f}% of customs value"))
            if duty_rule.get("taxRate") is None:
                missing.append(f"{duty_rule['taxName']} rate for {destination}")
            else:
                tax = quantize((customs_value + duty) * Decimal(duty_rule["taxRate"]), display_currency)
                comps.append(Component("tax", duty_rule["taxName"], tax, display_currency, "estimated", "on_delivery",
                                       f"{Decimal(duty_rule['taxRate']) * 100:.1f}% of value + duty"))
            if duty_rule.get("handlingFee") is None:
                missing.append("customs handling fee")
            else:
                fee = conv(parse_amount(duty_rule["handlingFee"]), duty_rule["feeCurrency"])
                comps.append(Component("handling", "Customs/handling fee", fee, display_currency, "estimated", "on_delivery"))
    if payment_fx_fee_rate is not None and item is not None:
        fee = quantize(item * parse_amount(payment_fx_fee_rate), display_currency)
        comps.append(Component("fx_fee", "Card currency conversion fee", fee, display_currency, "calculated", "retailer_collected",
                               f"{parse_amount(payment_fx_fee_rate) * 100}% assumed card fee"))
    else:
        assumptions.append("Card/payment conversion fee not included")

    if missing:
        return LandedCost("cannot_estimate", None, display_currency, comps, assumptions, missing,
                          duty_rule.get("source") if duty_rule else None, duty_rule.get("effectiveDate") if duty_rule else None)
    total = quantize(sum((c.amount for c in comps if c.amount is not None), Decimal(0)), display_currency)
    return LandedCost("estimated", total, display_currency, comps, assumptions, [],
                      duty_rule["source"], duty_rule["effectiveDate"])
