"""Text product search (spec §6): exact identifiers first, then token/alias/typo matching."""
from __future__ import annotations

import re

SYNONYMS = {"phone": "smartphone", "mobile": "smartphone", "gpu": "graphics", "earphones": "earbuds", "notebook": "laptop"}


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def compact(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def lev1(a: str, b: str) -> bool:
    """True if optimal-string-alignment distance <= 1 (one typo or one adjacent swap)."""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        d = [i for i in range(len(a)) if a[i] != b[i]]
        return len(d) == 1 or (len(d) == 2 and d[1] == d[0] + 1 and a[d[0]] == b[d[1]] and a[d[1]] == b[d[0]])
    if len(a) > len(b):
        a, b = b, a
    return any(b[:i] + b[i + 1:] == a for i in range(len(b)))


def score_product(q: str, product: dict, category_name: str = "") -> tuple[int, str | None, str]:
    """Returns (score, matched_variant_id, match_kind)."""
    qc = compact(q)
    if not qc:
        return 0, None, "none"
    for v in product["variants"]:
        if qc in (compact(v["sku"]), compact(v.get("mpn", ""))):
            return 1000, v["id"], "exact_variant_identifier"
    if qc == compact(product["modelNumber"]):
        return 900, None, "exact_model_number"
    tokens = [SYNONYMS.get(t, t) for t in norm(q).split()]
    hay_name = norm(f"{product['brand']} {product['name']}").split()
    hay_alias = [norm(a) for a in product.get("aliases", [])]
    hay_cat = norm(category_name).split()
    hay_attrs = [norm(str(x)) for v in product["variants"] for x in v["attributes"].values()]
    if norm(q) in hay_alias or norm(q) == norm(product["name"]):
        return 800, None, "name_or_alias"
    score = 0
    for t in tokens:
        if t in hay_name:
            score += 100
        elif any(t in a.split() for a in hay_alias):
            score += 80
        elif len(t) >= 4 and any(lev1(t, h) for h in hay_name):
            score += 60
        elif t in hay_cat or any(lev1(t, h) for h in hay_cat if len(t) >= 5):
            score += 25
        elif any(t in a.split() for a in hay_attrs):
            score += 20
        else:
            score -= 30
    return max(score, 0), None, "token" if score > 0 else "none"


def search(q: str, products: list[dict], categories: dict[str, str]) -> list[dict]:
    res = []
    for p in products:
        s, vid, kind = score_product(q, p, categories.get(p["categoryId"], ""))
        if s > 0:
            res.append({"product": p, "score": s, "variantId": vid, "matchKind": kind})
    res.sort(key=lambda r: -r["score"])
    return res
