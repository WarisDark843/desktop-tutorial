from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

from app.domain import alerts, history, landed_cost, ranking, search, valuation
from app.domain.fx import RateTable, convert
from app.domain.money import MoneyError, parse_amount, quantize
from app.providers.demo import DemoProvider

NOW = datetime(2026, 12, 8, 12, tzinfo=timezone.utc)
RATES = RateTable("USD", {"INR": Decimal("84.62"), "EUR": Decimal("0.9241"), "JPY": Decimal("151.37"), "GBP": Decimal("0.7893")},
                  "test", NOW - timedelta(hours=1), "mid", is_live=False)
demo = DemoProvider()


# --- currency math ---
def test_float_amount_rejected():
    with pytest.raises(MoneyError):
        parse_amount(0.1)


def test_quantize_bankers_rounding_and_jpy_zero_places():
    assert quantize(Decimal("2.345"), "USD") == Decimal("2.34")
    assert quantize(Decimal("2.355"), "USD") == Decimal("2.36")
    assert quantize(Decimal("1234.5"), "JPY") == Decimal("1234")


def test_convert_preserves_source_and_marks_estimate():
    c = convert("699.99", "USD", "INR", RATES, now=NOW)
    assert c.source_amount == Decimal("699.99") and c.source_currency == "USD"
    assert c.amount == Decimal("59233.15")
    assert c.is_estimate and not c.is_stale


def test_convert_cross_rate_and_same_currency():
    c = convert("100", "EUR", "GBP", RATES, now=NOW)
    assert c.amount == quantize(Decimal(100) * Decimal("0.7893") / Decimal("0.9241"), "GBP")
    same = convert("5", "USD", "USD", RATES, now=NOW)
    assert same.amount == Decimal("5.00") and not same.is_estimate


def test_convert_missing_and_stale_rate():
    c = convert("1", "USD", "KRW", RATES, now=NOW)
    assert c.amount is None and "No exchange rate" in c.unavailable_reason
    old = convert("1", "USD", "INR", RATES, now=NOW + timedelta(days=3))
    assert old.is_stale
    bad = convert("1", "USD", "XYZ", RATES, now=NOW)
    assert bad.amount is None


# --- landed cost ---
RULE = {"dutyRate": "0.20", "taxName": "IGST", "taxRate": "0.18", "handlingFee": "250.00", "feeCurrency": "INR",
        "source": "test", "effectiveDate": "2026-04-01"}


def test_landed_cost_full_estimate():
    r = landed_cost.estimate(item_price="100.00", item_currency="USD", origin="US", destination="IN", display_currency="INR",
                             shipping="35.00", shipping_status="provider_reported", duty_rule=RULE, rates=RATES)
    assert r.status == "estimated"
    item, ship = Decimal("8462.00"), Decimal("2961.70")
    duty = quantize((item + ship) * Decimal("0.20"), "INR")
    tax = quantize((item + ship + duty) * Decimal("0.18"), "INR")
    assert r.total == item + ship + duty + tax + Decimal("250.00")
    assert {c.key: c.payable for c in r.components}["duty"] == "on_delivery"


def test_landed_cost_cannot_estimate_without_rule_or_shipping():
    r = landed_cost.estimate(item_price="100", item_currency="USD", origin="US", destination="IN", display_currency="INR",
                             shipping=None, shipping_status="provider_reported", duty_rule=None, rates=RATES)
    assert r.status == "cannot_estimate" and r.total is None and len(r.missing) == 2


def test_landed_cost_unknown_tax_rate():
    rule = dict(RULE, taxRate=None, taxName="Sales tax")
    r = landed_cost.estimate(item_price="100", item_currency="USD", origin="GB", destination="US", display_currency="USD",
                             shipping="10", shipping_status="provider_reported", duty_rule=rule, rates=RATES)
    assert r.status == "cannot_estimate"


# --- ranking ---
def _offer(i, price, cond="new", **kw):
    o = {"id": f"o{i}", "variantId": "v", "retailerId": "r", "country": "US", "currency": "USD", "listedPrice": price,
         "condition": cond, "availability": "in_stock", "lastCheckedAt": "2026-12-08T10:00:00Z", "matchConfidence": 0.99,
         "shipping": {"amount": "0.00"}}
    o.update(kw)
    return o


def _ranked(offers, trust=None):
    items = [ranking.RankedOffer(o, Decimal(o["listedPrice"]), flags=ranking.offer_flags(o, trust, NOW)) for o in offers]
    return ranking.rank_offers(items)


def test_conditions_never_mixed():
    g = _ranked([_offer(1, "100"), _offer(2, "50", "used"), _offer(3, "70", "refurbished")])
    assert [i.offer["id"] for i in g["new"]] == ["o1"]
    assert g["used"][0].rank == 1 and g["new"][0].rank == 1


def test_excludes_stale_uncertain_unavailable():
    g = _ranked([_offer(1, "10", lastCheckedAt="2026-11-01T00:00:00Z"), _offer(2, "11", matchConfidence=0.6),
                 _offer(3, "12", availability="out_of_stock"), _offer(4, "20")])
    eligible = [i.offer["id"] for i in g["new"] if i.eligible]
    assert eligible == ["o4"]
    assert g["new"][0].offer["id"] == "o4"
    assert all("Excluded" in i.reason for i in g["new"] if not i.eligible)


def test_best_label_requires_known_shipping():
    g = _ranked([_offer(1, "10", shipping={"amount": None}), _offer(2, "20")])
    assert g["new"][0].label == "lowest_listed" and "shipping unknown" in g["new"][0].reason
    g2 = _ranked([_offer(1, "10")])
    assert g2["new"][0].label == "best_value"


def test_flagged_seller_excluded():
    g = _ranked([_offer(1, "5")], trust="flagged")
    assert not g["new"][0].eligible


# --- history ---
def test_history_periods_only_with_real_data_and_gaps_reported():
    obs = demo.history("va_as12_128_blk", "rt_demo_in")
    avail = history.available_periods(obs, demo.as_of)
    assert avail["24h"] and avail["90d"] and not avail["1y"]
    s = history.series(obs, "90d", demo.as_of)
    assert s["gaps"] and "Not interpolated" in s["gaps"][0]["reason"]
    assert Decimal(s["stats"]["min"]) <= Decimal(s["stats"]["average"]) <= Decimal(s["stats"]["max"])


def test_history_empty():
    assert not any(history.available_periods([], NOW).values())


# --- alerts ---
def test_alert_threshold_cooldown_dedupe():
    a = alerts.Alert(id="a", type="price_target", variant_id="v", currency="USD", target_price=Decimal("100"))
    o = _offer(1, "99.00")
    fire, key = alerts.evaluate(a, o, Decimal("99.00"), NOW)
    assert fire
    a.last_fired_key, a.last_fired_at = key, NOW
    assert alerts.evaluate(a, o, Decimal("99.00"), NOW + timedelta(days=1))[0] is False  # same condition dedupe
    o2 = _offer(1, "98.00")
    assert alerts.evaluate(a, o2, Decimal("98.00"), NOW + timedelta(hours=1))[0] is False  # cooldown
    assert alerts.evaluate(a, o2, Decimal("98.00"), NOW + timedelta(hours=13))[0] is True
    assert alerts.evaluate(a, _offer(1, "101"), Decimal("101"), NOW + timedelta(days=2))[0] is False


def test_alert_percent_drop_and_validation():
    a = alerts.Alert(id="b", type="percent_drop", variant_id="v", currency="USD", percent=Decimal("10"), baseline_price=Decimal("200"))
    assert alerts.validate(a) == []
    assert alerts.evaluate(a, _offer(1, "180"), Decimal("180"), NOW)[0]
    assert not alerts.evaluate(a, _offer(1, "181"), Decimal("181"), NOW)[0]
    assert alerts.validate(alerts.Alert(id="c", type="percent_drop", variant_id="v", currency="USD", percent=Decimal("150")))


def test_paused_alert_and_back_in_stock():
    a = alerts.Alert(id="c", type="back_in_stock", variant_id="v", currency="USD")
    assert alerts.evaluate(a, _offer(1, "5"), None, NOW)[0]
    a.paused = True
    assert not alerts.evaluate(a, _offer(1, "5"), None, NOW)[0]


# --- valuation ---
def test_valuation_range_and_evidence():
    v = valuation.value(valuation.ValuationInput("va_as12_128_blk", "good", 6), demo.listings("va_as12_128_blk"))
    assert v.status == "ok" and v.low < v.typical < v.high
    assert v.sample_size == 9 and v.evidence_kinds["completed_sale"] == 3
    assert len(v.comparables) == 3 and "not a guaranteed" in v.note


def test_valuation_weak_and_withheld():
    weak = valuation.value(valuation.ValuationInput("va_la14_32_1tb", "good", 3), demo.listings("va_la14_32_1tb"))
    assert weak.status == "weak_evidence" and weak.confidence == "low"
    none = valuation.value(valuation.ValuationInput("nope", "good", 3), [])
    assert none.status == "withheld" and none.typical is None


def test_valuation_defects_lower_value():
    base = valuation.value(valuation.ValuationInput("va_v8_16g", "good", 6), demo.listings("va_v8_16g"))
    worse = valuation.value(valuation.ValuationInput("va_v8_16g", "good", 6, has_box=False, defects=["scratch"]), demo.listings("va_v8_16g"))
    assert worse.typical < base.typical


# --- search / variant matching ---
def test_search_exact_identifier_ranks_first():
    cats = {c["id"]: c["name"] for c in demo.categories()}
    r = search.search("NW-AS12-256-BLK", demo.products(), cats)
    assert r[0]["variantId"] == "va_as12_256_blk" and r[0]["matchKind"] == "exact_variant_identifier"


def test_search_typo_alias_and_no_results():
    cats = {c["id"]: c["name"] for c in demo.categories()}
    assert search.search("auroar", demo.products(), cats)[0]["product"]["id"] == "pr_aurora_s12"
    assert search.search("echopods", demo.products(), cats)[0]["product"]["id"] == "pr_echopods3"
    assert search.search("zzzz qqqq", demo.products(), cats) == []


def test_variants_not_merged_by_display_name():
    p = demo.product("pr_aurora_s12")
    ids = {v["id"] for v in p["variants"]}
    assert len(ids) == 2 and len({v["sku"] for v in p["variants"]}) == 2


def test_demo_dataset_flagged():
    assert demo.data["isDemo"] is True
    assert all(o["provider"] == "demo" for o in demo.data["offers"])
    assert all(".example/" in o["sourceUrl"] for o in demo.data["offers"])
