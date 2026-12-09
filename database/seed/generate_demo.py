"""Deterministic generator for the PRICEX *DEMO* dataset.

Everything produced here is SAMPLE DATA. Product names, brands, retailers,
sellers and prices are fictional and must always be shown with a DEMO label.
It exists so the UI, ranking, currency and valuation logic can be exercised
without live provider credentials (spec §2 "Release boundaries", §15).

Run:  python3 -I database/seed/generate_demo.py
Writes packages/shared/demo/demo-catalog.json
"""
from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_EVEN
from pathlib import Path

AS_OF = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)
OUT = Path(__file__).resolve().parents[2] / "packages/shared/demo/demo-catalog.json"


def iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def money(x: float, places: int = 2) -> str:
    q = Decimal(1).scaleb(-places)
    return str(Decimal(str(x)).quantize(q, rounding=ROUND_HALF_EVEN))


CURRENCY_PLACES = {"INR": 2, "USD": 2, "EUR": 2, "GBP": 2, "CNY": 2, "JPY": 0, "KRW": 0}

retailers = [
    {"id": "rt_demo_in", "name": "Demo Mart India", "country": "IN", "currency": "INR", "domain": "demo-mart-in.example", "isMarketplace": False},
    {"id": "rt_demo_us", "name": "Sample Store US", "country": "US", "currency": "USD", "domain": "sample-store-us.example", "isMarketplace": False},
    {"id": "rt_demo_gb", "name": "Example Electronics UK", "country": "GB", "currency": "GBP", "domain": "example-electronics-uk.example", "isMarketplace": False},
    {"id": "rt_demo_de", "name": "Muster Markt DE", "country": "DE", "currency": "EUR", "domain": "muster-markt-de.example", "isMarketplace": False},
    {"id": "rt_demo_jp", "name": "Tameshi Shop JP", "country": "JP", "currency": "JPY", "domain": "tameshi-shop-jp.example", "isMarketplace": False},
    {"id": "rt_demo_mp", "name": "Demo Marketplace", "country": "IN", "currency": "INR", "domain": "demo-marketplace.example", "isMarketplace": True},
]
sellers = [
    {"id": "sl_mp_verified", "retailerId": "rt_demo_mp", "name": "Verified Demo Seller", "trust": "verified"},
    {"id": "sl_mp_new", "retailerId": "rt_demo_mp", "name": "New Demo Seller", "trust": "unknown"},
    {"id": "sl_mp_flagged", "retailerId": "rt_demo_mp", "name": "Flagged Demo Seller", "trust": "flagged"},
]

categories = [
    {"id": "cat_phones", "name": "Smartphones", "hsCode": "8517.13"},
    {"id": "cat_laptops", "name": "Laptops", "hsCode": "8471.30"},
    {"id": "cat_gpu", "name": "Graphics cards", "hsCode": "8473.30"},
    {"id": "cat_audio", "name": "Headphones & earbuds", "hsCode": "8518.30"},
]

# base USD price per variant (fictional)
products = [
    {
        "id": "pr_aurora_s12", "brand": "Northwind (demo brand)", "name": "Aurora S12", "categoryId": "cat_phones",
        "modelNumber": "NW-AS12", "aliases": ["aurora s12", "as12", "nw as12", "northwind phone"],
        "generation": "2026", "successorId": None, "releaseDate": "2026-03-10",
        "specs": {"Display": "6.4 in OLED, 120 Hz", "Chip": "Demo N3 octa-core", "Battery": "4,800 mAh", "Camera": "50 MP main + 12 MP ultra-wide"},
        "companyTickers": ["AAPL", "005930.KS", "TSM"],
        "variants": [
            {"id": "va_as12_128_blk", "sku": "NW-AS12-128-BLK", "mpn": "AS12128B", "attributes": {"storage": "128 GB", "ram": "8 GB", "colour": "Black", "region": "Global"}, "usd": 699},
            {"id": "va_as12_256_blk", "sku": "NW-AS12-256-BLK", "mpn": "AS12256B", "attributes": {"storage": "256 GB", "ram": "8 GB", "colour": "Black", "region": "Global"}, "usd": 799},
        ],
    },
    {
        "id": "pr_lumen_air14", "brand": "Lumen (demo brand)", "name": "Lumen Air 14", "categoryId": "cat_laptops",
        "modelNumber": "LA14-2026", "aliases": ["lumen air", "air 14", "la14"],
        "generation": "2026", "successorId": None, "releaseDate": "2026-05-02",
        "specs": {"Display": "14 in 2.8K", "CPU": "Demo 12-core", "Weight": "1.25 kg", "Battery": "70 Wh"},
        "companyTickers": ["INTC", "AMD"],
        "variants": [
            {"id": "va_la14_16_512", "sku": "LA14-16-512", "mpn": "LA1416512", "attributes": {"ram": "16 GB", "storage": "512 GB", "colour": "Silver", "region": "Global"}, "usd": 1099},
            {"id": "va_la14_32_1tb", "sku": "LA14-32-1T", "mpn": "LA14321T", "attributes": {"ram": "32 GB", "storage": "1 TB", "colour": "Silver", "region": "Global"}, "usd": 1449},
        ],
    },
    {
        "id": "pr_volt8", "brand": "Voltix (demo brand)", "name": "Volt 8 Graphics Card", "categoryId": "cat_gpu",
        "modelNumber": "VX-V8-16G", "aliases": ["volt 8", "v8 gpu", "voltix 8"],
        "generation": "2025", "successorId": None, "releaseDate": "2025-09-18",
        "specs": {"Memory": "16 GB GDDR7", "Power": "250 W", "Outputs": "3x DP, 1x HDMI"},
        "companyTickers": ["NVDA", "AMD", "TSM"],
        "variants": [
            {"id": "va_v8_16g", "sku": "VX-V8-16G", "mpn": "V816G", "attributes": {"memory": "16 GB", "region": "Global"}, "usd": 549},
        ],
    },
    {
        "id": "pr_echopods3", "brand": "Echo (demo brand)", "name": "EchoPods 3", "categoryId": "cat_audio",
        "modelNumber": "EP3", "aliases": ["echo pods", "echopods", "ep3 earbuds"],
        "generation": "2024", "successorId": None, "releaseDate": "2024-10-01",
        "specs": {"ANC": "Yes", "Battery": "6 h (30 h with case)", "Charging": "USB-C, Qi"},
        "companyTickers": ["AAPL"],
        "variants": [
            {"id": "va_ep3_white", "sku": "EP3-WHT", "mpn": "EP3W", "attributes": {"colour": "White", "region": "Global"}, "usd": 179},
        ],
    },
]

# demo FX: units of quote currency per 1 USD
demo_fx = {"USD": 1, "INR": 84.62, "EUR": 0.9241, "GBP": 0.7893, "JPY": 151.37, "CNY": 7.2148, "KRW": 1381.5}

# country multipliers vs USD price (fictional market spread)
country_factor = {"rt_demo_in": 1.07, "rt_demo_us": 1.0, "rt_demo_gb": 1.04, "rt_demo_de": 1.06, "rt_demo_jp": 0.97, "rt_demo_mp": 1.0}
shipping_local = {"IN": 0, "US": 0, "GB": 4.99, "DE": 0, "JP": 0}


def local_price(usd: float, retailer: dict, factor_extra: float = 1.0) -> str:
    cur = retailer["currency"]
    val = usd * country_factor[retailer["id"]] * factor_extra * demo_fx[cur]
    places = CURRENCY_PLACES[cur]
    if places == 0:
        val = round(val / 10) * 10
    else:
        val = math.floor(val) + 0.99 if cur != "INR" else round(val / 100) * 100 - 1
    return money(val, places)


offers = []
history = []
oc = 0
for p in products:
    for vi, v in enumerate(p["variants"]):
        for ri, r in enumerate(retailers):
            if r["isMarketplace"]:
                continue
            # make coverage uneven on purpose: JP doesn't carry laptops, DE doesn't carry earbuds
            if (r["id"] == "rt_demo_jp" and p["categoryId"] == "cat_laptops") or (r["id"] == "rt_demo_de" and p["categoryId"] == "cat_audio"):
                continue
            oc += 1
            stale = (r["id"] == "rt_demo_gb" and vi == 0)
            checked = AS_OF - (timedelta(days=9) if stale else timedelta(hours=1 + (oc % 7)))
            on_sale = (oc % 4 == 0)
            price = local_price(v["usd"], r, 0.92 if on_sale else 1.0)
            avail = "out_of_stock" if (oc % 9 == 0) else ("unknown" if oc % 11 == 0 else "in_stock")
            ship_known = r["country"] != "JP"
            offers.append({
                "id": f"of_{oc:03d}", "variantId": v["id"], "productId": p["id"], "retailerId": r["id"], "sellerId": None,
                "country": r["country"], "currency": r["currency"], "listedPrice": price,
                "originalPrice": local_price(v["usd"], r) if on_sale else None,
                "condition": "new", "availability": avail, "lastCheckedAt": iso(checked),
                "shipping": {"amount": money(shipping_local[r["country"]], CURRENCY_PLACES[r["currency"]]) if ship_known else None,
                              "currency": r["currency"], "destination": r["country"], "assumption": "Standard domestic delivery to the retailer's own country"},
                "shipsInternational": r["id"] in ("rt_demo_us", "rt_demo_jp", "rt_demo_gb"),
                "intlShipping": {"amount": money(35 if r["currency"] != "JPY" else 0, CURRENCY_PLACES[r["currency"]]) if r["id"] != "rt_demo_jp" else None, "currency": r["currency"]},
                "warranty": "1 year manufacturer (demo)", "returns": "14 days (demo)",
                "matchConfidence": 0.99 if not (r["id"] == "rt_demo_jp" and vi == 1) else 0.62,
                "matchNote": None if not (r["id"] == "rt_demo_jp" and vi == 1) else "Listing title omits storage size; variant uncertain",
                "sourceUrl": f"https://{r['domain']}/p/{v['sku'].lower()}", "provider": "demo",
                "ingestedAt": iso(checked + timedelta(minutes=2)),
            })
            # history: 120 days daily with an outage gap; only for IN/US/DE retailers
            if r["id"] in ("rt_demo_in", "rt_demo_us", "rt_demo_de"):
                base = float(price)
                for d in range(120, -1, -1):
                    if 40 <= d <= 45:  # provider outage: no observations, never interpolated
                        continue
                    t = AS_OF - timedelta(days=d, hours=2)
                    drift = 1 + 0.06 * math.sin((d + vi * 7 + ri * 3) / 13) + (0.05 if d > 60 else 0)
                    val = base * drift
                    places = CURRENCY_PLACES[r["currency"]]
                    history.append({"variantId": v["id"], "retailerId": r["id"], "condition": "new", "observedAt": iso(t),
                                    "price": money(round(val, places) if places else round(val), places), "currency": r["currency"],
                                    "stock": "in_stock", "source": "demo"})
                if r["id"] == "rt_demo_in":
                    for h in range(23, 0, -1):
                        t = AS_OF - timedelta(hours=h)
                        val = base * (1 + 0.004 * math.sin(h / 3))
                        history.append({"variantId": v["id"], "retailerId": r["id"], "condition": "new", "observedAt": iso(t),
                                        "price": money(val, 2), "currency": r["currency"], "stock": "in_stock", "source": "demo"})

        # marketplace refurbished + used offers in IN
        for si, s in enumerate(sellers):
            oc += 1
            cond = "refurbished" if si == 0 else "used"
            factor = 0.78 if cond == "refurbished" else (0.62 if si == 1 else 0.41)
            offers.append({
                "id": f"of_{oc:03d}", "variantId": v["id"], "productId": p["id"], "retailerId": "rt_demo_mp", "sellerId": s["id"],
                "country": "IN", "currency": "INR", "listedPrice": local_price(v["usd"], retailers[5], factor),
                "originalPrice": None, "condition": cond, "availability": "in_stock",
                "lastCheckedAt": iso(AS_OF - timedelta(hours=3 + si)),
                "shipping": {"amount": "99.00" if si else "0.00", "currency": "INR", "destination": "IN", "assumption": "Delivery within India"},
                "shipsInternational": False, "intlShipping": None,
                "warranty": "6 months seller (demo)" if cond == "refurbished" else None, "returns": "7 days (demo)" if si == 0 else None,
                "matchConfidence": 0.95 if si != 2 else 0.7, "matchNote": None if si != 2 else "Seller listing missing model number",
                "sourceUrl": f"https://demo-marketplace.example/item/{v['sku'].lower()}-{s['id']}", "provider": "demo",
                "ingestedAt": iso(AS_OF - timedelta(hours=3 + si) + timedelta(minutes=3)),
            })

used_listings = []
uc = 0
conds = ["like_new", "good", "good", "fair", "fair", "poor"]
for p in products:
    for v in p["variants"]:
        for i in range(9 if v["id"] != "va_la14_32_1tb" else 2):
            uc += 1
            c = conds[i % len(conds)]
            cf = {"like_new": 0.74, "good": 0.64, "fair": 0.53, "poor": 0.38}[c]
            age = 2 + (i * 3) % 14
            kind = "completed_sale" if i % 3 == 0 else "active_asking"
            val = v["usd"] * cf * (1 - age * 0.008) * demo_fx["INR"] * (1.0 if kind == "completed_sale" else 1.06)
            used_listings.append({
                "id": f"ul_{uc:03d}", "variantId": v["id"], "condition": c, "ageMonths": age, "kind": kind,
                "price": money(round(val / 50) * 50, 2), "currency": "INR", "country": "IN",
                "observedAt": iso(AS_OF - timedelta(days=3 + i * 4)), "accessories": i % 2 == 0, "box": i % 3 != 1,
                "source": "demo", "url": f"https://demo-marketplace.example/sold/{uc}",
            })

# DEMO tax/duty table — not legal or customs advice
duty_rules = [
    {"destination": "IN", "categoryId": "cat_phones", "dutyRate": "0.20", "taxName": "IGST", "taxRate": "0.18", "handlingFee": "250.00", "feeCurrency": "INR", "source": "DEMO rule table (not official)", "effectiveDate": "2026-04-01"},
    {"destination": "IN", "categoryId": "cat_laptops", "dutyRate": "0.00", "taxName": "IGST", "taxRate": "0.18", "handlingFee": "250.00", "feeCurrency": "INR", "source": "DEMO rule table (not official)", "effectiveDate": "2026-04-01"},
    {"destination": "IN", "categoryId": "cat_audio", "dutyRate": "0.20", "taxName": "IGST", "taxRate": "0.18", "handlingFee": "250.00", "feeCurrency": "INR", "source": "DEMO rule table (not official)", "effectiveDate": "2026-04-01"},
    {"destination": "GB", "categoryId": "cat_phones", "dutyRate": "0.00", "taxName": "VAT", "taxRate": "0.20", "handlingFee": "8.00", "feeCurrency": "GBP", "source": "DEMO rule table (not official)", "effectiveDate": "2026-01-01"},
    {"destination": "DE", "categoryId": "cat_phones", "dutyRate": "0.00", "taxName": "VAT", "taxRate": "0.19", "handlingFee": "6.00", "feeCurrency": "EUR", "source": "DEMO rule table (not official)", "effectiveDate": "2026-01-01"},
    {"destination": "US", "categoryId": "cat_phones", "dutyRate": "0.00", "taxName": "Sales tax", "taxRate": None, "handlingFee": None, "feeCurrency": "USD", "source": "DEMO rule table (not official)", "effectiveDate": "2026-01-01"},
]

companies = [
    {"ticker": "NVDA", "name": "NVIDIA Corporation", "exchange": "NASDAQ", "currency": "USD", "categories": ["cat_gpu"]},
    {"ticker": "AMD", "name": "Advanced Micro Devices, Inc.", "exchange": "NASDAQ", "currency": "USD", "categories": ["cat_gpu", "cat_laptops"]},
    {"ticker": "INTC", "name": "Intel Corporation", "exchange": "NASDAQ", "currency": "USD", "categories": ["cat_laptops"]},
    {"ticker": "AAPL", "name": "Apple Inc.", "exchange": "NASDAQ", "currency": "USD", "categories": ["cat_phones", "cat_audio"]},
    {"ticker": "005930.KS", "name": "Samsung Electronics Co., Ltd.", "exchange": "KRX", "currency": "KRW", "categories": ["cat_phones"]},
    {"ticker": "TSM", "name": "Taiwan Semiconductor Manufacturing Co. (ADR)", "exchange": "NYSE", "currency": "USD", "categories": ["cat_gpu", "cat_phones"]},
]

for p in products:
    for v in p["variants"]:
        del v["usd"]

data = {
    "_notice": "DEMO DATASET. All products, brands, retailers, sellers, prices, history and used listings are fictional sample data. Never present as live.",
    "isDemo": True,
    "asOf": iso(AS_OF),
    "countries": [
        {"code": "IN", "name": "India", "currency": "INR", "supported": True},
        {"code": "US", "name": "United States", "currency": "USD", "supported": True},
        {"code": "GB", "name": "United Kingdom", "currency": "GBP", "supported": True},
        {"code": "DE", "name": "Germany", "currency": "EUR", "supported": True},
        {"code": "JP", "name": "Japan", "currency": "JPY", "supported": True},
        {"code": "CN", "name": "China", "currency": "CNY", "supported": False},
        {"code": "KR", "name": "South Korea", "currency": "KRW", "supported": False},
    ],
    "currencies": [{"code": c, "places": p} for c, p in CURRENCY_PLACES.items()],
    "fxRates": {"base": "USD", "provider": "demo", "rateType": "mid (demo, not live)", "observedAt": iso(AS_OF - timedelta(hours=6)),
                "rates": {k: str(Decimal(str(v))) for k, v in demo_fx.items()}},
    "categories": categories, "retailers": retailers, "sellers": sellers, "products": products,
    "offers": offers, "priceHistory": history, "usedListings": used_listings, "dutyRules": duty_rules, "companies": companies,
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(data, separators=(",", ":")))
print(f"wrote {OUT} offers={len(offers)} history={len(history)} used={len(used_listings)}")
