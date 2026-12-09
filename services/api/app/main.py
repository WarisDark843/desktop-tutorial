"""PRICEX API v1 (FastAPI). Run: uvicorn app.main:app --reload  (from services/api)."""
from __future__ import annotations

import time
import uuid
from collections import defaultdict, deque
from dataclasses import asdict
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import Depends, FastAPI, File, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .auth import current_user
from .config import settings
from .domain import alerts as alerts_d
from .domain import analysis, history, image_validation, landed_cost, ranking, search, url_safety, valuation
from .domain.fx import convert
from .errors import ApiError
from .providers.demo import DemoProvider
from .providers.live import PendingLlm, PendingMarketData, PendingNews, PendingVision

app = FastAPI(title="PRICEX API", version="1.0.0", docs_url="/v1/docs", openapi_url="/v1/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["*"], allow_headers=["*"])

demo = DemoProvider()
PENDING = {"market_data": PendingMarketData(), "news": PendingNews(), "vision": PendingVision(), "llm": PendingLlm()}
_hits: dict[str, deque] = defaultdict(deque)
_alerts: dict[str, dict[str, dict]] = defaultdict(dict)  # user_id -> alert_id -> alert (dev store; prod: price_alerts table)
_idempotency: dict[tuple[str, str], str] = {}
click_log: list[dict] = []


def _now() -> datetime:
    # Demo data is frozen at its as-of time so freshness labels stay meaningful.
    return demo.as_of if settings.data_mode == "demo" else datetime.now(timezone.utc)


def _require_demo_mode():
    if settings.data_mode != "demo":
        raise ApiError(503, "provider_pending", "Live shopping providers are not configured yet (PENDING owner approval).")


@app.middleware("http")
async def request_context(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex
    request.state.request_id = rid
    ip = request.client.host if request.client else "unknown"
    q = _hits[ip]
    now = time.monotonic()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= settings.rate_limit_per_minute:
        return JSONResponse({"error": {"code": "rate_limited", "message": "Too many requests. Try again shortly.", "requestId": rid}},
                            status_code=429, headers={"X-Request-ID": rid, "Retry-After": "30"})
    q.append(now)
    try:
        resp = await call_next(request)
    except Exception:  # never leak stack traces
        resp = JSONResponse({"error": {"code": "internal", "message": "Something went wrong. Please retry.", "requestId": rid}}, status_code=500)
    resp.headers["X-Request-ID"] = rid
    return resp


@app.exception_handler(ApiError)
async def api_error(request: Request, exc: ApiError):
    return JSONResponse({"error": {"code": exc.code, "message": exc.message, "requestId": getattr(request.state, "request_id", None)}},
                        status_code=exc.status)


def envelope(data, **meta):
    return {"data": data, "meta": {"isDemo": settings.data_mode == "demo", "dataAsOf": _now().isoformat(), **meta}}


# ---------- meta ----------
@app.get("/v1/health")
def health():
    return {"status": "ok", "dataMode": settings.data_mode, "authConfigured": settings.auth_configured}


@app.get("/v1/meta")
def meta():
    d = demo.data
    providers = [
        {"category": "catalog_offers", "status": "DEMO" if settings.data_mode == "demo" else "PENDING"},
        {"category": "fx", "status": "DEMO" if settings.data_mode == "demo" else "IMPLEMENTED (Frankfurter/ECB)"},
        {"category": "used_market", "status": "DEMO" if settings.data_mode == "demo" else "PENDING"},
        {"category": "market_data", "status": "PENDING"}, {"category": "news", "status": "PENDING"},
        {"category": "vision", "status": "PENDING"}, {"category": "llm", "status": "PENDING (rule-based summary active)"},
        {"category": "auth", "status": "CONFIGURED" if settings.auth_configured else "PENDING"},
    ]
    return envelope({"countries": d["countries"], "currencies": d["currencies"], "providers": providers,
                     "retailers": d["retailers"], "affiliateEnabled": settings.affiliate_enabled})


# ---------- discovery ----------
@app.get("/v1/products/search")
def product_search(q: str = "", category: str | None = None, limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0)):
    _require_demo_mode()
    cats = {c["id"]: c["name"] for c in demo.categories()}
    products = demo.products()
    if category:
        products = [p for p in products if p["categoryId"] == category]
    res = search.search(q, products, cats) if q.strip() else [{"product": p, "score": 0, "variantId": None, "matchKind": "browse"} for p in products]
    total = len(res)
    return envelope(res[offset:offset + limit], total=total, limit=limit, offset=offset)


@app.get("/v1/products/{pid}")
def product_detail(pid: str):
    _require_demo_mode()
    p = demo.product(pid)
    if not p:
        raise ApiError(404, "not_found", "Product not found.")
    return envelope(p)


class UrlScanIn(BaseModel):
    url: str = Field(max_length=2048)


@app.post("/v1/scan/url")
def scan_url(body: UrlScanIn):
    try:
        url, host = url_safety.parse(body.url)
    except url_safety.UnsafeUrl as e:
        raise ApiError(422, "unsafe_url", str(e))
    retailers = {r["domain"]: r for r in demo.data["retailers"]}
    r = next((v for d, v in retailers.items() if host == d or host.endswith("." + d)), None)
    if not r:
        return envelope({"status": "unsupported_retailer", "host": host,
                         "message": "This retailer is not supported yet. PRICEX only reads product data through permitted APIs."})
    # Supported (demo) retailers: resolve identity from the URL path, never by fetching/scraping.
    offer = next((o for o in demo.data["offers"] if o["sourceUrl"] == url.split("?")[0]), None)
    if not offer:
        return envelope({"status": "not_found", "host": host, "message": "No product matched this URL."})
    return envelope({"status": "matched", "productId": offer["productId"], "variantId": offer["variantId"], "offerId": offer["id"],
                     "confidence": offer["matchConfidence"], "method": "known retailer URL pattern (no page fetch)"})


@app.post("/v1/scan/image")
async def scan_image(file: UploadFile = File(...)):
    data = await file.read(image_validation.MAX_BYTES + 1)
    try:
        info = image_validation.inspect(data)
    except image_validation.InvalidImage as e:
        raise ApiError(422, "invalid_image", str(e))
    finally:
        del data  # image is not persisted (spec §6 retention)
    return envelope({"status": "provider_pending", "image": asdict(info), "candidates": [],
                     "message": "Image recognition provider is not configured yet. Your image was validated and discarded."})


# ---------- offers / fx / landed cost ----------
def _rates():
    return demo.latest()


def _ranked(pid: str, display: str, destination: str | None, sort: str):
    rates = _rates()
    retailers, sellers = demo.retailers(), demo.sellers()
    p = demo.product(pid)
    items = []
    for o in demo.offers_for_product(pid):
        c = convert(o["listedPrice"], o["currency"], display, rates, now=_now())
        trust = sellers[o["sellerId"]]["trust"] if o.get("sellerId") else "verified"
        it = ranking.RankedOffer(o, c.amount, flags=ranking.offer_flags(o, trust, _now()))
        if destination:
            ship = o["shipping"]["amount"] if o["country"] == destination else (o.get("intlShipping") or {}).get("amount") if o.get("shipsInternational") else None
            if o["country"] != destination and not o.get("shipsInternational"):
                it.flags.append("does_not_ship_to_destination")
            else:
                lc = landed_cost.estimate(item_price=o["listedPrice"], item_currency=o["currency"], origin=o["country"],
                                          destination=destination, display_currency=display, shipping=ship,
                                          shipping_status="provider_reported", duty_rule=demo.duty_rule(destination, p["categoryId"]), rates=rates)
                it.landed = lc.total
        items.append(it)
    return ranking.rank_offers(items, sort=sort), rates, retailers


@app.get("/v1/products/{pid}/offers")
def product_offers(pid: str, display_currency: str = "USD", destination: str | None = None,
                   sort: Literal["converted_price", "local_price", "landed_cost", "retailer", "condition", "freshness"] = "converted_price"):
    _require_demo_mode()
    if not demo.product(pid):
        raise ApiError(404, "not_found", "Product not found.")
    groups, rates, retailers = _ranked(pid, display_currency.upper(), destination, sort)
    out = {k: [{"offer": it.offer, "retailer": retailers[it.offer["retailerId"]], "converted": str(it.converted) if it.converted is not None else None,
                "landedCost": str(it.landed) if it.landed is not None else None, "flags": it.flags, "eligible": it.eligible,
                "rank": it.rank, "label": it.label, "reason": it.reason} for it in v] for k, v in groups.items()}
    covered = sorted({o["country"] for o in demo.offers_for_product(pid)})
    return envelope(out, displayCurrency=display_currency.upper(), fx={"provider": rates.provider, "observedAt": rates.observed_at.isoformat(),
                    "rateType": rates.rate_type, "isLive": rates.is_live}, coveredCountries=covered)


class LandedIn(BaseModel):
    offer_id: str
    destination: str = Field(min_length=2, max_length=2)
    display_currency: str = Field(min_length=3, max_length=3)
    payment_fx_fee_rate: str | None = None


@app.post("/v1/landed-cost")
def landed(body: LandedIn):
    _require_demo_mode()
    o = demo.offer(body.offer_id)
    if not o:
        raise ApiError(404, "not_found", "Offer not found.")
    p = demo.product(o["productId"])
    intl = o["country"] != body.destination
    if intl and not o.get("shipsInternational"):
        raise ApiError(422, "no_international_shipping", "This retailer does not report shipping to your destination.")
    ship = (o.get("intlShipping") or {}).get("amount") if intl else o["shipping"]["amount"]
    r = landed_cost.estimate(item_price=o["listedPrice"], item_currency=o["currency"], origin=o["country"], destination=body.destination.upper(),
                             display_currency=body.display_currency.upper(), shipping=ship, shipping_status="provider_reported",
                             duty_rule=demo.duty_rule(body.destination.upper(), p["categoryId"]), rates=_rates(),
                             payment_fx_fee_rate=body.payment_fx_fee_rate)
    d = asdict(r)
    d["total"] = str(r.total) if r.total is not None else None
    for c in d["components"]:
        c["amount"] = str(c["amount"]) if c["amount"] is not None else None
    return envelope(d)


@app.get("/v1/fx/latest")
def fx_latest():
    t = _rates()
    return envelope({"base": t.base, "rates": {k: str(v) for k, v in t.rates.items()}, "provider": t.provider,
                     "observedAt": t.observed_at.isoformat(), "rateType": t.rate_type, "isLive": t.is_live})


# ---------- history / valuation / analysis ----------
@app.get("/v1/variants/{vid}/history")
def variant_history(vid: str, period: Literal["24h", "7d", "30d", "90d", "1y", "all"] = "30d", retailer_id: str | None = None):
    _require_demo_mode()
    if retailer_id is None:
        raise ApiError(422, "retailer_required", "History is retailer-specific; choose a retailer (aggregated history is not offered).")
    obs = demo.history(vid, retailer_id)
    avail = history.available_periods(obs, _now())
    if not avail.get(period):
        return envelope({"period": period, "available": avail, "points": [], "gaps": [], "stats": None,
                         "message": "Not enough real observations for this period."})
    s = history.series(obs, period, _now())
    s["available"] = avail
    s["scope"] = "retailer-specific"
    return envelope(s)


class ValuationIn(BaseModel):
    variant_id: str
    condition: Literal["poor", "fair", "good", "like_new"]
    age_months: int = Field(ge=0, le=240)
    has_accessories: bool = True
    has_box: bool = True
    battery_health: int | None = Field(default=None, ge=0, le=100)
    defects: list[str] = Field(default_factory=list, max_length=10)


@app.post("/v1/valuation")
def value(body: ValuationIn):
    _require_demo_mode()
    v = valuation.value(valuation.ValuationInput(**body.model_dump()), demo.listings(body.variant_id))
    d = asdict(v)
    for k in ("low", "typical", "high", "suggested_listing"):
        d[k] = str(d[k]) if d[k] is not None else None
    return envelope(d)


@app.get("/v1/products/{pid}/analysis")
def product_analysis(pid: str, display_currency: str = "USD"):
    _require_demo_mode()
    p = demo.product(pid)
    if not p:
        raise ApiError(404, "not_found", "Product not found.")
    groups, _, _ = _ranked(pid, display_currency.upper(), None, "converted_price")
    stats = None
    top = next((it for it in groups["new"] if it.eligible), None)
    if top:
        obs = demo.history(top.offer["variantId"], top.offer["retailerId"])
        if history.available_periods(obs, _now())["90d"]:
            st = history.series(obs, "90d", _now())["stats"]
            if st:
                cv = convert(st["min"], st["currency"], display_currency.upper(), _rates(), now=_now())
                stats = dict(st, min=str(cv.amount), max=str(convert(st["max"], st["currency"], display_currency.upper(), _rates(), now=_now()).amount),
                             currency=display_currency.upper())
    return envelope(analysis.build(p, groups["new"], stats, data_version=demo.data["asOf"], as_of=_now(), display_currency=display_currency.upper()))


# ---------- markets ----------
@app.get("/v1/markets/companies")
def companies(category: str | None = None):
    cs = [c for c in demo.data["companies"] if not category or category in c["categories"]]
    return envelope([dict(c, quote=None, quoteStatus="PENDING provider") for c in cs])


@app.get("/v1/markets/quote/{ticker}")
def quote(ticker: str):
    raise ApiError(503, "provider_pending", "Market data provider not configured (PENDING owner approval). No quote shown.")


# ---------- redirect / affiliate ----------
class RedirectIn(BaseModel):
    offer_id: str


@app.post("/v1/redirect")
def redirect(body: RedirectIn):
    o = demo.offer(body.offer_id)
    if not o:
        raise ApiError(404, "not_found", "Offer not found.")
    allow = {r["domain"] for r in demo.data["retailers"]}
    try:
        url, host = url_safety.parse(o["sourceUrl"])
    except url_safety.UnsafeUrl as e:
        raise ApiError(422, "unsafe_redirect", str(e))
    if not any(host == d or host.endswith("." + d) for d in allow):
        raise ApiError(422, "unsafe_redirect", "Retailer domain not on the allowlist.")
    click_id = uuid.uuid4().hex
    click_log.append({"clickId": click_id, "offerId": o["id"], "at": datetime.now(timezone.utc).isoformat(), "campaign": None})
    stale = "stale" in ranking.offer_flags(o, None, _now())
    return envelope({"url": url, "clickId": click_id, "affiliate": False,
                     "warnings": ["Retailer price, stock, shipping and checkout terms may change."] + (["Offer data is stale."] if stale else [])})


# ---------- alerts (auth required) ----------
class AlertIn(BaseModel):
    type: Literal["price_target", "percent_drop", "back_in_stock"]
    variant_id: str
    currency: str = Field(min_length=3, max_length=3)
    target_price: Decimal | None = None
    percent: Decimal | None = None
    baseline_price: Decimal | None = None
    country: str | None = None
    retailer_id: str | None = None


@app.get("/v1/alerts")
def list_alerts(user: str = Depends(current_user)):
    return envelope(list(_alerts[user].values()))


@app.post("/v1/alerts", status_code=201)
def create_alert(body: AlertIn, request: Request, user: str = Depends(current_user)):
    key = request.headers.get("idempotency-key")
    if key and (user, key) in _idempotency:
        return envelope(_alerts[user][_idempotency[(user, key)]])
    a = alerts_d.Alert(id=uuid.uuid4().hex, **body.model_dump())
    errs = alerts_d.validate(a)
    if errs:
        raise ApiError(422, "invalid_alert", "; ".join(errs))
    dup = next((x for x in _alerts[user].values() if x["variant_id"] == a.variant_id and x["type"] == a.type and not x["paused"]), None)
    if dup:
        raise ApiError(409, "duplicate_alert", "You already have an active alert of this type for this product.")
    rec = jsonable(asdict(a))
    _alerts[user][a.id] = rec
    if key:
        _idempotency[(user, key)] = a.id
    return envelope(rec)


class AlertPatch(BaseModel):
    paused: bool | None = None
    target_price: Decimal | None = None
    percent: Decimal | None = None


@app.patch("/v1/alerts/{aid}")
def patch_alert(aid: str, body: AlertPatch, user: str = Depends(current_user)):
    rec = _alerts[user].get(aid)  # scoped by user: no IDOR
    if not rec:
        raise ApiError(404, "not_found", "Alert not found.")
    for k, v in body.model_dump(exclude_none=True).items():
        rec[k] = str(v) if isinstance(v, Decimal) else v
    return envelope(rec)


@app.delete("/v1/alerts/{aid}", status_code=204)
def delete_alert(aid: str, user: str = Depends(current_user)):
    if _alerts[user].pop(aid, None) is None:
        raise ApiError(404, "not_found", "Alert not found.")


@app.delete("/v1/account", status_code=202)
def delete_account(user: str = Depends(current_user)):
    if not settings.supabase_service_role_key:
        raise ApiError(503, "auth_pending", "Account deletion service is not configured yet.")
    # Production: call Supabase Admin API auth.admin.deleteUser(user) server-side, cascade user-owned rows,
    # anonymise affiliate_clicks, and write a user_data_requests audit row. See docs/architecture.md.
    _alerts.pop(user, None)
    return envelope({"status": "scheduled"})


def jsonable(d: dict) -> dict:
    return {k: (str(v) if isinstance(v, Decimal) else v.total_seconds() if hasattr(v, "total_seconds") else v) for k, v in d.items()}
