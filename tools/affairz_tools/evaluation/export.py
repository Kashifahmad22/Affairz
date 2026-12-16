from ..api_client import AffairzClient
from ..config import load_settings


def fetch_export(client: AffairzClient | None = None) -> dict:
    data = (client or AffairzClient(load_settings())).export()
    for key in ("articles", "questions", "judgments"):
        if not isinstance(data, dict) or not isinstance(data.get(key), list):
            raise ValueError(f"Unexpected export shape: missing {key}")
    return data
