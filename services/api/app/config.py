"""Settings from environment. Secrets are only ever read server-side (spec §5, §18)."""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    data_mode: str = os.getenv("PRICEX_DATA_MODE", "demo")  # demo | live
    supabase_url: str | None = os.getenv("SUPABASE_URL") or None
    supabase_jwt_secret: str | None = os.getenv("SUPABASE_JWT_SECRET") or None
    supabase_service_role_key: str | None = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or None
    cors_origins: tuple[str, ...] = tuple(o for o in os.getenv("CORS_ORIGINS", "http://localhost:8081").split(",") if o)
    rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "120"))
    affiliate_enabled: bool = os.getenv("AFFILIATE_ENABLED", "false").lower() == "true"

    @property
    def auth_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_jwt_secret)


settings = Settings()
