import sys
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "workers"))

from alert_worker import Worker  # noqa: E402
from app.domain.alerts import Alert  # noqa: E402
from app.providers.demo import DemoProvider  # noqa: E402


def test_worker_fires_once_then_dedupes():
    sent = []
    p = DemoProvider()
    w = Worker(p, notify=lambda a, o: sent.append(o["id"]))
    a = Alert(id="x", type="price_target", variant_id="va_v8_16g", currency="USD", target_price=Decimal("600"))
    assert len(w.run_once([a], now=p.as_of)) == 1
    assert w.run_once([a], now=p.as_of + timedelta(hours=1)) == []
    assert len(sent) == 1


def test_worker_retries_then_logs_failure():
    p = DemoProvider()

    def boom(a, o):
        raise ConnectionError()
    w = Worker(p, notify=boom)
    a = Alert(id="y", type="back_in_stock", variant_id="va_v8_16g", currency="USD")
    logs = w.run_once([a], now=p.as_of)
    assert logs[0].status == "failed" and logs[0].attempts == 3
    assert a.last_fired_key is None  # not marked fired, so it retries next run
