import pytest

from affairz_tools.ai.base import AiOutputError, check_article_draft, check_question_list
from affairz_tools.ai.gemini import GeminiProvider
from affairz_tools.ai.registry import get_provider
from affairz_tools.config import ConfigError, Settings


def settings(provider="none", key=None):
    return Settings(ai_provider=provider, gemini_api_key=key, gemini_model="m", api_url="http://x", admin_token=None)


def test_registry_none_returns_none():
    assert get_provider(settings("none")) is None


def test_gemini_without_key_raises():
    with pytest.raises(ConfigError, match="GEMINI_API_KEY is not set"):
        get_provider(settings("gemini"))


def test_unknown_provider_lists_valid_names():
    with pytest.raises(ConfigError, match="none, gemini"):
        get_provider(settings("openai"))


class FakeResponse:
    def __init__(self, text):
        self.text = text


class FakeModels:
    def __init__(self, text=None, error=None):
        self.text, self.error, self.calls = text, error, []

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return FakeResponse(self.text)


class FakeClient:
    def __init__(self, **kw):
        self.models = FakeModels(**kw)


def test_gemini_draft_uses_grounding_prompt_and_validates():
    client = FakeClient(text='{"headlineEn":"H","summaryEn":"S","contentEn":"C","importantFacts":["f"],"headlineHi":""}')
    provider = GeminiProvider("SECRET-KEY", "model-x", client=client)
    out = provider.draft_article("source body", "The Source", ["Polity"])
    assert out == {"headlineEn": "H", "summaryEn": "S", "contentEn": "C", "importantFacts": ["f"]}
    call = client.models.calls[0]
    assert call["model"] == "model-x"
    assert "ONLY the text" in call["config"]["system_instruction"] and "never copy" in call["config"]["system_instruction"]
    assert "source body" in call["contents"][0]
    assert "SECRET-KEY" not in repr(provider)


def test_gemini_rejects_invalid_json_and_hides_provider_error_details():
    with pytest.raises(AiOutputError, match="valid JSON"):
        GeminiProvider("k", "m", client=FakeClient(text="not json")).draft_article("t", "s", [])
    from affairz_tools.ai.base import AiProviderError

    boom = GeminiProvider("k", "m", client=FakeClient(error=RuntimeError("key=SECRET-KEY leaked")))
    with pytest.raises(AiProviderError) as info:
        boom.draft_article("t", "s", [])
    assert "SECRET-KEY" not in str(info.value)


def test_gemini_extract_questions_sends_image_and_checks_output():
    client = FakeClient(text='[{"questionNumber":1,"format":"SINGLE_CORRECT","questionEn":"Q","options":[{"label":"A","textEn":"x"},{"label":"B"}]}]')
    out = GeminiProvider("k", "m", client=client).extract_questions(b"png", "PRELIMS")
    assert out[0]["questionNumber"] == 1
    assert client.models.calls[0]["contents"][0]["inline_data"]["data"] == b"png"


@pytest.mark.parametrize("draft", [
    {"headlineEn": "H", "summaryEn": "", "contentEn": "C"},  # model said it cannot summarise: rejected, not filled in
    {"headlineEn": "H", "summaryEn": "S", "contentEn": "C", "extra": "x"},
    {"headlineEn": "H", "summaryEn": "S", "contentEn": "C", "importantFacts": "nope"},
    {"headlineEn": "H" * 301, "summaryEn": "S", "contentEn": "C"},
    "string",
])
def test_invalid_article_drafts_rejected(draft):
    with pytest.raises(AiOutputError):
        check_article_draft(draft)


@pytest.mark.parametrize("questions,stage", [
    ([{"questionNumber": 0, "format": "SINGLE_CORRECT"}], "PRELIMS"),
    ([{"questionNumber": 1, "format": "DESCRIPTIVE"}], "PRELIMS"),
    ([{"questionNumber": 1, "format": "SINGLE_CORRECT"}], "MAINS"),
    ([{"questionNumber": 1, "format": "SINGLE_CORRECT", "confidence": 0.9}], "PRELIMS"),
    ([{"questionNumber": 1, "format": "SINGLE_CORRECT", "options": [{"textEn": "no label"}]}], "PRELIMS"),
    ({"questionNumber": 1}, "PRELIMS"),
    ([{"questionNumber": 1, "format": "SINGLE_CORRECT", "answerLabel": "A"}], "PRELIMS"),
    ([{"questionNumber": 1, "format": "DESCRIPTIVE", "options": [{"label": "A"}]}], "MAINS"),
])
def test_invalid_question_lists_rejected(questions, stage):
    with pytest.raises(AiOutputError):
        check_question_list(questions, stage)
