"""Alert evaluation worker (spec §11, §16).

Loop: load active alerts -> fetch latest offers via the provider adapter -> convert -> evaluate
with cooldown/dedupe -> deliver via notifier -> write notification_logs with retry policy.

Storage and push delivery are injected so this runs against Postgres + Expo Push in production
and against in-memory fakes in tests. Run once:  python -m workers.alert_worker  (from services/)
"""
from __future__ import annotations

import sys
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))

from app.domain import alerts as alerts_d  # noqa: E402
from app.domain.fx import convert  # noqa: E402
from app.providers.demo import DemoProvider  # noqa: E402

MAX_DELIVERY_ATTEMPTS = 3


@dataclass
class DeliveryLog:
    alert_id: str
    dedupe_key: str
    status: str
    attempts: int
    at: str
    error: str | None = None


@dataclass
class Worker:
    provider: DemoProvider
    notify: Callable[[alerts_d.Alert, dict], None]
    logs: list[DeliveryLog] = field(default_factory=list)

    def run_once(self, active: list[alerts_d.Alert], now: datetime | None = None) -> list[DeliveryLog]:
        now = now or datetime.now(timezone.utc)
        rates = self.provider.latest()
        fired: list[DeliveryLog] = []
        for a in active:
            offers = [o for o in self.provider.data["offers"] if o["variantId"] == a.variant_id]
            for o in offers:
                c = convert(o["listedPrice"], o["currency"], a.currency, rates, now=now)
                ok, key = alerts_d.evaluate(a, o, c.amount, now)
                if not ok:
                    continue
                log = self._deliver(a, o, key, now)
                fired.append(log)
                if log.status == "delivered":
                    a.last_fired_at, a.last_fired_key = now, key
                break  # one notification per alert per run
        return fired

    def _deliver(self, a, o, key, now) -> DeliveryLog:
        err = None
        for attempt in range(1, MAX_DELIVERY_ATTEMPTS + 1):
            try:
                self.notify(a, o)
                log = DeliveryLog(a.id, key, "delivered", attempt, now.isoformat())
                self.logs.append(log)
                return log
            except Exception as e:  # noqa: BLE001
                err = type(e).__name__
                time.sleep(min(0.01 * 2 ** attempt, 1))
        log = DeliveryLog(a.id, key, "failed", MAX_DELIVERY_ATTEMPTS, now.isoformat(), err)
        self.logs.append(log)
        return log


if __name__ == "__main__":
    from decimal import Decimal
    w = Worker(DemoProvider(), notify=lambda a, o: print(f"[DEMO] alert {a.id}: {o['id']} {o['listedPrice']} {o['currency']}"))
    demo_alert = alerts_d.Alert(id="demo", type="price_target", variant_id="va_v8_16g", currency="USD", target_price=Decimal("600"))
    print(w.run_once([demo_alert], now=w.provider.as_of))
