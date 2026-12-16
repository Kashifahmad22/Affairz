from ..config import ConfigError, Settings
from .base import AiProvider

VALID_PROVIDERS = ("none", "gemini")


def get_provider(settings: Settings) -> AiProvider | None:
    name = (settings.ai_provider or "none").strip().lower()
    if name == "none":
        return None
    if name == "gemini":
        if not settings.gemini_api_key:
            raise ConfigError("GEMINI_API_KEY is not set")
        from .gemini import GeminiProvider

        return GeminiProvider(api_key=settings.gemini_api_key, model=settings.gemini_model)
    raise ConfigError(f"Unknown AI_PROVIDER {name!r}; valid values: {', '.join(VALID_PROVIDERS)}")
