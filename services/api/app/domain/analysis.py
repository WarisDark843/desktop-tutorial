"""Evidence-grounded product analysis (spec §12).

This module builds the *structured evidence pack* and a deterministic, rule-based
summary. Every statement carries citations to offer IDs / observations. When an LLM
provider is configured, it receives only this pack and must return the same schema;
the output is validated before display. No LLM is called when credentials are absent.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal


def build(product: dict, ranked_new: list, history_stats: dict | None, data_version: str, as_of: datetime,
          display_currency: str) -> dict:
    facts, interp, warnings = [], [], []
    eligible = [r for r in ranked_new if r.eligible and r.converted is not None]
    if eligible:
        lo, hi = eligible[0], max(eligible, key=lambda r: r.converted)
        spread = (hi.converted - lo.converted) / lo.converted * 100 if lo.converted else Decimal(0)
        facts.append({"text": f"{len(eligible)} eligible new offers; converted prices range "
                              f"{lo.converted} to {hi.converted} {display_currency} (spread {spread:.1f}%).",
                      "citations": [lo.offer["id"], hi.offer["id"]], "kind": "calculated"})
        countries = sorted({r.offer["country"] for r in eligible})
        facts.append({"text": "Eligible offers observed in: " + ", ".join(countries) + ".",
                      "citations": [r.offer["id"] for r in eligible], "kind": "provider_reported"})
    else:
        warnings.append("No eligible new offers: cannot compare prices.")
    excluded = [r for r in ranked_new if not r.eligible]
    if excluded:
        facts.append({"text": f"{len(excluded)} offers excluded (stale, uncertain match, unavailable or flagged seller).",
                      "citations": [r.offer["id"] for r in excluded], "kind": "calculated"})
    if history_stats:
        facts.append({"text": f"Over the stored history window the lowest observed price was {history_stats['min']} and the "
                              f"highest {history_stats['max']} ({history_stats['count']} observations).",
                      "citations": ["price_history"], "kind": "calculated"})
    else:
        warnings.append("Not enough stored history to describe a trend.")
    if product.get("releaseDate"):
        facts.append({"text": f"Release date on record: {product['releaseDate']}; generation {product.get('generation')}.",
                      "citations": ["catalog"], "kind": "provider_reported"})
    # guidance: conservative, assumption-explicit
    guidance, conf = "compare", "low"
    if eligible and history_stats:
        current = eligible[0].converted
        lo_hist = Decimal(history_stats["min"]) if history_stats.get("currency") == display_currency else None
        if lo_hist is not None and current <= lo_hist * Decimal("1.03"):
            guidance, conf = "buy_now_reasonable", "medium"
            interp.append("Current lowest eligible price is within 3% of the lowest stored observation.")
        else:
            guidance = "consider_waiting"
            interp.append("Current lowest price is above the stored low; prices have been lower in this window.")
    interp.append("Future prices cannot be predicted; this is not a guarantee.")
    return {
        "engine": "rule_based_v1", "llmProvider": None, "dataVersion": data_version, "generatedAt": as_of.isoformat(),
        "facts": facts, "interpretation": interp, "guidance": guidance, "confidence": conf,
        "assumptions": [f"Prices converted to {display_currency}", "Only eligible new-condition offers considered"],
        "warnings": warnings, "risks": ["Retailer price and stock can change after the last check"],
    }
