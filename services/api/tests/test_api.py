import importlib
import time

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient

SECRET = "test-secret-not-real-0123456789abcdef"


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", SECRET)
    import app.config, app.auth, app.main
    importlib.reload(app.config); importlib.reload(app.auth); importlib.reload(app.main)
    return TestClient(app.main.app)


def token(sub="user-a", exp_in=3600):
    return jwt.encode({"sub": sub, "aud": "authenticated", "exp": int(time.time()) + exp_in}, SECRET, algorithm="HS256")


def test_health_and_meta(client):
    assert client.get("/v1/health").json()["status"] == "ok"
    m = client.get("/v1/meta").json()
    assert m["meta"]["isDemo"] is True
    assert any(p["category"] == "vision" and p["status"] == "PENDING" for p in m["data"]["providers"])


def test_search_and_error_format(client):
    r = client.get("/v1/products/search", params={"q": "aurora"})
    assert r.status_code == 200 and r.json()["data"][0]["product"]["id"] == "pr_aurora_s12"
    assert "X-Request-ID" in r.headers
    nf = client.get("/v1/products/nope")
    assert nf.status_code == 404 and set(nf.json()["error"]) == {"code", "message", "requestId"}


def test_offers_grouped_and_source_preserved(client):
    r = client.get("/v1/products/pr_aurora_s12/offers", params={"display_currency": "INR", "destination": "IN", "sort": "landed_cost"}).json()
    assert set(r["data"]) >= {"new", "refurbished", "used"}
    o = r["data"]["new"][0]
    assert o["offer"]["currency"] and o["offer"]["listedPrice"] and o["converted"]
    assert r["meta"]["fx"]["isLive"] is False


def test_landed_cost_endpoint(client):
    r = client.post("/v1/landed-cost", json={"offer_id": "of_002", "destination": "IN", "display_currency": "INR"})
    d = r.json()["data"]
    assert d["status"] == "estimated" and d["total"] and "Not legal" in d["disclaimer"]
    r2 = client.post("/v1/landed-cost", json={"offer_id": "of_004", "destination": "IN", "display_currency": "INR"})
    assert r2.status_code == 422  # DE retailer does not ship internationally


def test_history_requires_retailer_and_period(client):
    assert client.get("/v1/variants/va_as12_128_blk/history").status_code == 422
    r = client.get("/v1/variants/va_as12_128_blk/history", params={"retailer_id": "rt_demo_in", "period": "1y"}).json()
    assert r["data"]["points"] == [] and r["data"]["available"]["1y"] is False


def test_url_scan(client):
    assert client.post("/v1/scan/url", json={"url": "http://169.254.169.254/"}).status_code == 422
    ok = client.post("/v1/scan/url", json={"url": "https://demo-mart-in.example/p/nw-as12-128-blk"}).json()
    assert ok["data"]["status"] == "matched"
    assert client.post("/v1/scan/url", json={"url": "https://unknown-shop.com/x"}).json()["data"]["status"] == "unsupported_retailer"


def test_image_scan_rejects_non_image(client):
    r = client.post("/v1/scan/image", files={"file": ("x.png", b"not an image at all, definitely not" * 2, "image/png")})
    assert r.status_code == 422


def test_redirect_logs_click(client):
    r = client.post("/v1/redirect", json={"offer_id": "of_001"}).json()["data"]
    assert r["url"].startswith("https://") and r["clickId"] and r["affiliate"] is False


def test_markets_pending_not_faked(client):
    assert client.get("/v1/markets/quote/NVDA").status_code == 503
    cs = client.get("/v1/markets/companies").json()["data"]
    assert all(c["quote"] is None for c in cs)


def test_alerts_auth_idor_and_duplicates(client):
    assert client.get("/v1/alerts").status_code == 401
    assert client.get("/v1/alerts", headers={"Authorization": f"Bearer {token(exp_in=-10)}"}).json()["error"]["code"] == "session_expired"
    assert client.get("/v1/alerts", headers={"Authorization": "Bearer forged.token.value"}).status_code == 401
    ha, hb = {"Authorization": f"Bearer {token('a')}"}, {"Authorization": f"Bearer {token('b')}"}
    body = {"type": "price_target", "variant_id": "va_v8_16g", "currency": "USD", "target_price": "500"}
    r = client.post("/v1/alerts", json=body, headers={**ha, "Idempotency-Key": "k1"})
    assert r.status_code == 201
    aid = r.json()["data"]["id"]
    assert client.post("/v1/alerts", json=body, headers={**ha, "Idempotency-Key": "k1"}).json()["data"]["id"] == aid
    assert client.post("/v1/alerts", json=body, headers=ha).status_code == 409
    assert client.patch(f"/v1/alerts/{aid}", json={"paused": True}, headers=hb).status_code == 404  # IDOR
    assert client.delete(f"/v1/alerts/{aid}", headers=hb).status_code == 404
    assert client.patch(f"/v1/alerts/{aid}", json={"paused": True}, headers=ha).json()["data"]["paused"] is True
    assert client.delete(f"/v1/alerts/{aid}", headers=ha).status_code == 204
    bad = client.post("/v1/alerts", json={**body, "target_price": "-1"}, headers=ha)
    assert bad.status_code == 422


def test_rate_limit(client, monkeypatch):
    import app.main as m
    import dataclasses
    monkeypatch.setattr(m, "settings", dataclasses.replace(m.settings, rate_limit_per_minute=3))
    m._hits.clear()
    codes = [client.get("/v1/health").status_code for _ in range(5)]
    assert codes.count(429) == 2


def test_frankfurter_adapter_with_mock_transport():
    from app.providers.live import FrankfurterFx
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"amount": 1.0, "base": "USD", "date": "2026-12-08", "rates": {"INR": 84.5, "EUR": 0.92}}))
    t = FrankfurterFx(httpx.Client(transport=transport)).latest("USD")
    assert t.is_live and str(t.rates["INR"]) == "84.5" and t.provider.startswith("frankfurter")


def test_pending_provider_raises():
    from app.providers.base import ProviderPending
    from app.providers.live import PendingVision
    with pytest.raises(ProviderPending):
        PendingVision().identify(b"x")
