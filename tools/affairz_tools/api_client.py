import httpx

from .config import Settings


TIMEOUT_SECONDS = 60.0


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(f"HTTP {status}: {message}")
        self.status = status
        self.message = message


class AffairzClient:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        headers = {"Authorization": f"Bearer {settings.admin_token}"} if settings.admin_token else {}
        self._http = httpx.Client(base_url=settings.api_url, headers=headers, timeout=TIMEOUT_SECONDS, transport=transport)

    def _request(self, method: str, path: str, json: dict | None = None):
        response = self._http.request(method, path, json=json)
        try:
            body = response.json()
        except ValueError:
            body = None
        if 300 <= response.status_code < 400:
            raise ApiError(response.status_code, "Unexpected redirect; check AFFAIRZ_API_URL")
        if response.status_code >= 300:
            message = None
            if isinstance(body, dict):
                error = body.get("error")
                message = error.get("message") if isinstance(error, dict) else None
            raise ApiError(response.status_code, message or response.text or response.reason_phrase)
        if not isinstance(body, dict) or body.get("success") is not True or "data" not in body:
            raise ApiError(response.status_code, "Unexpected response from API (not a success envelope with data)")
        return body["data"]

    def post_import(self, doc: dict) -> dict:
        return self._request("POST", "/admin/imports", doc)

    def post_tags(self, doc: dict) -> dict:
        return self._request("POST", "/admin/pyqs/tags", doc)

    def export(self) -> dict:
        return self._request("GET", "/admin/eval/export")

    def post_run(self, run: dict) -> str:
        return self._request("POST", "/admin/eval/runs", run)["id"]

    def list_subjects(self) -> list[dict]:
        return self._request("GET", "/catalog/subjects")
