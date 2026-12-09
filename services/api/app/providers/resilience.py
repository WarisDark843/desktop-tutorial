"""Retry with exponential backoff + jitter and a simple circuit breaker (spec §15, §19)."""
from __future__ import annotations

import random
import time
from dataclasses import dataclass, field
from typing import Callable, TypeVar

T = TypeVar("T")


@dataclass
class CircuitBreaker:
    name: str
    failure_threshold: int = 5
    reset_after_s: float = 60.0
    failures: int = 0
    opened_at: float | None = None
    log: list[dict] = field(default_factory=list)

    @property
    def state(self) -> str:
        if self.opened_at is None:
            return "closed"
        if time.monotonic() - self.opened_at >= self.reset_after_s:
            return "half_open"
        return "open"

    def call(self, fn: Callable[[], T], retries: int = 2, base_delay: float = 0.2, sleep=time.sleep) -> T:
        if self.state == "open":
            raise RuntimeError(f"{self.name}: circuit open")
        attempt = 0
        while True:
            try:
                result = fn()
                self.failures, self.opened_at = 0, None
                return result
            except Exception as exc:  # noqa: BLE001 - provider errors are heterogeneous
                attempt += 1
                self.failures += 1
                self.log.append({"provider": self.name, "error": type(exc).__name__, "attempt": attempt, "at": time.time()})
                if self.failures >= self.failure_threshold:
                    self.opened_at = time.monotonic()
                if attempt > retries or self.state == "open":
                    raise
                sleep(base_delay * (2 ** (attempt - 1)) * (0.5 + random.random()))
