import httpx
import pytest

from affairz_tools import api_client

from affairz_tools.api_client import AffairzClient, ApiError
from affairz_tools.config import Settings


def _settings():
    return Settings(ai_provider="none", gemini_api_key=None, gemini_model="m", api_url="http://api.test/api/v1", admin_token="tok")


def _client(handler):
    return AffairzClient(_settings(), transport=httpx.MockTransport(handler))


def test_client_raises_api_error_with_message():
    def handler(request):
        return httpx.Response(400, json={"success": False, "error": {"message": "items.2: bad label"}})

    with pytest.raises(ApiError) as exc:
        _client(handler).post_import({})
    assert exc.value.status == 400
    assert "bad label" in exc.value.message


def test_client_sends_bearer_and_unwraps_data():
    seen = {}

    def handler(request):
        seen["auth"] = request.headers["authorization"]
        seen["url"] = str(request.url)
        return httpx.Response(200, json={"success": True, "data": [{"id": "s1"}]})

    assert _client(handler).list_subjects() == [{"id": "s1"}]
    assert seen == {"auth": "Bearer tok", "url": "http://api.test/api/v1/catalog/subjects"}


def test_post_run_returns_id():
    def handler(request):
        assert request.url.path == "/api/v1/admin/eval/runs"
        return httpx.Response(201, json={"success": True, "data": {"id": "run1"}})

    assert _client(handler).post_run({"kind": "LINKING"}) == "run1"


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(200, text="<html>not json</html>"),
        httpx.Response(200, json={"success": False, "data": {}}),
        httpx.Response(200, json={"success": True}),
        httpx.Response(302, headers={"location": "http://elsewhere"}),
    ],
)
def test_unexpected_success_shapes_and_redirects_raise(response):
    with pytest.raises(ApiError) as exc:
        _client(lambda request: response).export()
    assert "tok" not in str(exc.value) and "authorization" not in str(exc.value).lower()


def test_client_timeout_is_set():
    assert api_client.TIMEOUT_SECONDS > 0
    assert _client(lambda r: httpx.Response(200, json={"success": True, "data": {}}))._http.timeout.read == api_client.TIMEOUT_SECONDS


def test_settings_repr_hides_secrets():
    s = Settings(ai_provider="none", gemini_api_key="gem-secret", gemini_model="m", api_url="u", admin_token="adm-secret")
    assert "gem-secret" not in repr(s) and "adm-secret" not in repr(s)


def test_post_tags_sends_to_the_admin_tags_endpoint():
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        return httpx.Response(200, json={"success": True, "data": {"applied": 1}})

    assert _client(handler).post_tags({"meta": {}, "tags": []}) == {"applied": 1}
    assert seen["url"].endswith("/admin/pyqs/tags")
