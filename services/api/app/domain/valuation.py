"""Second-hand valuation as a range with evidence (spec §10). Never a guaranteed price."""
from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_EVEN
from statistics import median

CONDITION_ORDER = ["poor", "fair", "good", "like_new"]
CONDITION_ADJ = {"poor": Decimal("0.72"), "fair": Decimal("0.86"), "good": Decimal("1.00"), "like_new": Decimal("1.12")}
MIN_SAMPLE = 4
AGE_ADJ_PER_MONTH = Decimal("0.008")


@dataclass
class ValuationInput:
    variant_id: str
    condition: str
    age_months: int
    has_accessories: bool = True
    has_box: bool = True
    battery_health: int | None = None
    defects: list[str] = field(default_factory=list)


@dataclass
class Valuation:
    status: str  # ok | weak_evidence | withheld
    low: Decimal | None
    typical: Decimal | None
    high: Decimal | None
    suggested_listing: Decimal | None
    currency: str
    confidence: str  # high | medium | low | none
    sample_size: int
    evidence_kinds: dict[str, int]
    comparables: list[dict]
    adjustments: list[str]
    data_date: str | None
    note: str


def _q(x: Decimal) -> Decimal:
    return (x / 50).quantize(Decimal(1), rounding=ROUND_HALF_EVEN) * 50


def value(inp: ValuationInput, listings: list[dict], currency: str = "INR") -> Valuation:
    if inp.condition not in CONDITION_ADJ:
        raise ValueError("condition must be one of " + ", ".join(CONDITION_ORDER))
    comps = [l for l in listings if l["variantId"] == inp.variant_id and l["currency"] == currency]
    kinds = {"completed_sale": sum(1 for c in comps if c["kind"] == "completed_sale"),
             "active_asking": sum(1 for c in comps if c["kind"] == "active_asking")}
    if len(comps) < 2:
        return Valuation("withheld", None, None, None, None, currency, "none", len(comps), kinds, comps, [], None,
                         "Not enough comparable listings for this exact variant. Estimate withheld.")
    adjustments: list[str] = []
    normalised = []
    for c in comps:
        # normalise every comparable to the user's condition and age
        p = Decimal(c["price"])
        if c["kind"] == "active_asking":
            p *= Decimal("0.94")  # asking prices typically exceed completed sales
        p = p / CONDITION_ADJ[c["condition"]] * CONDITION_ADJ[inp.condition]
        p *= 1 - AGE_ADJ_PER_MONTH * (inp.age_months - c["ageMonths"])
        normalised.append((p, c))
    adjustments.append("Active asking prices discounted 6% toward completed-sale level")
    adjustments.append(f"Comparables adjusted to '{inp.condition}' condition and {inp.age_months} months age")
    factor = Decimal(1)
    if not inp.has_accessories:
        factor -= Decimal("0.04"); adjustments.append("-4% missing original accessories")
    if not inp.has_box:
        factor -= Decimal("0.02"); adjustments.append("-2% no original box")
    if inp.battery_health is not None and inp.battery_health < 80:
        factor -= Decimal("0.08"); adjustments.append("-8% battery health below 80%")
    if inp.defects:
        factor -= Decimal("0.05") * len(inp.defects); adjustments.append(f"-{5 * len(inp.defects)}% for reported defects")
    vals = sorted(p * factor for p, _ in normalised)
    typ = Decimal(median(vals))
    weak = len(comps) < MIN_SAMPLE or kinds["completed_sale"] == 0
    spread = Decimal("0.18") if weak else Decimal("0.10")
    low, high = typ * (1 - spread), typ * (1 + spread)
    best = sorted(normalised, key=lambda pc: (pc[1]["condition"] != inp.condition, abs(pc[1]["ageMonths"] - inp.age_months)))[:3]
    conf = "low" if weak else ("high" if len(comps) >= 8 and kinds["completed_sale"] >= 3 else "medium")
    data_date = max(c["observedAt"] for c in comps)
    return Valuation(
        "weak_evidence" if weak else "ok", _q(low), _q(typ), _q(high), _q(typ * Decimal("1.05")), currency, conf, len(comps), kinds,
        [dict(c, adjustedPrice=str(_q(p))) for p, c in best], adjustments, data_date,
        ("Small or asking-only sample: range widened." if weak else "Range from comparable listings of the exact variant.")
        + " Estimated resale range, not a guaranteed sale price.")
