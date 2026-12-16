import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    ai_provider: str
    gemini_api_key: str | None = field(repr=False)
    gemini_model: str
    api_url: str
    admin_token: str | None = field(repr=False)


def load_settings() -> Settings:
    env = os.environ
    return Settings(
        ai_provider=env.get("AI_PROVIDER") or "none",
        gemini_api_key=env.get("GEMINI_API_KEY") or None,
        gemini_model=env.get("GEMINI_MODEL") or "gemini-2.5-flash",
        api_url=(env.get("AFFAIRZ_API_URL") or "http://localhost:4000/api/v1").rstrip("/"),
        admin_token=env.get("AFFAIRZ_ADMIN_TOKEN") or None,
    )


class ConfigError(Exception):
    """Toolkit configuration is missing or invalid. Messages never contain secret values."""
