"""Price-history integrity (spec §11): only real observations, explicit gaps, period stats."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

PERIODS = {"24h": timedelta(hours=24), "7d": timedelta(days=7), "30d": timedelta(days=30),
           "90d": timedelta(days=90), "1y": timedelta(days=365), "all": None}
GAP_THRESHOLD = timedelta(days=2)


def _ts(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def available_periods(obs: list[dict], now: datetime) -> dict[str, bool]:
    """A period is offered only if it contains >= 2 real observations and the series
    actually reaches back to (close to) the start of the period."""
    if not obs:
        return {k: False for k in PERIODS}
    first = min(_ts(o["observedAt"]) for o in obs)
    out = {}
    for k, span in PERIODS.items():
        if span is None:
            out[k] = len(obs) >= 2
            continue
        inside = [o for o in obs if now - _ts(o["observedAt"]) <= span]
        out[k] = len(inside) >= 2 and (now - first) >= span * 0.8
    return out


def series(obs: list[dict], period: str, now: datetime) -> dict:
    if period not in PERIODS:
        raise ValueError("unknown period")
    span = PERIODS[period]
    pts = sorted((o for o in obs if span is None or now - _ts(o["observedAt"]) <= span), key=lambda o: o["observedAt"])
    gaps = []
    for a, b in zip(pts, pts[1:]):
        if _ts(b["observedAt"]) - _ts(a["observedAt"]) > GAP_THRESHOLD:
            gaps.append({"from": a["observedAt"], "to": b["observedAt"], "reason": "No observations recorded (provider gap). Not interpolated."})
    currencies = {o["currency"] for o in pts}
    stats = None
    if pts and len(currencies) == 1:
        vals = [Decimal(o["price"]) for o in pts]
        stats = {"min": str(min(vals)), "max": str(max(vals)), "average": str((sum(vals) / len(vals)).quantize(Decimal("0.01"))),
                 "count": len(vals), "currency": next(iter(currencies)), "methodology": f"Simple mean/min/max of {len(vals)} stored observations in the selected period; no interpolation."}
    return {"period": period, "points": pts, "gaps": gaps, "stats": stats,
            "mixedCurrency": len(currencies) > 1}
