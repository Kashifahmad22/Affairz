import json

import pytest

from affairz_tools.ai import gemini
from affairz_tools.ai.base import AiProviderError

TAG = {"subject": "History", "currentAffairsLevel": 0, "caType": "NONE", "reason": "Static fact.", "confidence": 0.9}


class Err(Exception):
    def __init__(self, code):
        self.code = code


class Models:
    def __init__(self, outcomes):
        self.outcomes, self.calls = list(outcomes), 0

    def generate_content(self, **_):
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return type("R", (), {"text": json.dumps(outcome)})()


def provider(outcomes, monkeypatch):
    monkeypatch.setattr(gemini, "_sleep", lambda _s: None)
    client = type("C", (), {"models": Models(outcomes)})()
    return gemini.GeminiProvider("k", "m", client=client), client.models


def test_transient_server_errors_are_retried(monkeypatch):
    p, models = provider([Err(503), Err(500), TAG], monkeypatch)
    assert p.classify_question({"questionNumber": 1, "questionEn": "q"}, "2020-10-11", [])["subject"] == "History"
    assert models.calls == 3


def test_permanent_errors_are_not_retried_and_hide_details(monkeypatch):
    p, models = provider([Err(403)], monkeypatch)
    with pytest.raises(AiProviderError) as info:
        p.classify_question({"questionNumber": 1, "questionEn": "q"}, "2020-10-11", [])
    assert models.calls == 1 and "403" in str(info.value) and "k" != str(info.value)


def test_gives_up_after_the_last_attempt(monkeypatch):
    p, models = provider([Err(503)] * 5, monkeypatch)
    with pytest.raises(AiProviderError):
        p.classify_question({"questionNumber": 1, "questionEn": "q"}, "2020-10-11", [])
    assert models.calls == 5


def test_schema_restricts_subject_and_type():
    props = gemini.TAG_SCHEMA["properties"]
    assert "History" in props["subject"]["enum"] and "NONE" in props["caType"]["enum"]


def test_batch_classification_matches_tags_to_questions_and_flags_missing_ones(monkeypatch):
    answer = [{"questionNumber": 2, **TAG}, {"questionNumber": 1, **TAG, "subject": "Astrology"}]
    p, _ = provider([answer], monkeypatch)
    out = p.classify_batch([{"questionNumber": 1, "questionEn": "a"}, {"questionNumber": 2, "questionEn": "b"}, {"questionNumber": 3, "questionEn": "c"}], "2020-10-11", [])
    assert out[0]["questionNumber"] == 1 and "error" in out[0]          # invalid subject recorded, not repaired
    assert out[1]["subject"] == "History"
    assert "error" in out[2]                                           # the model skipped question 3


def test_rate_limits_wait_longer(monkeypatch):
    waits = []
    monkeypatch.setattr(gemini, "_sleep", waits.append)
    client = type("C", (), {"models": Models([Err(429), TAG])})()
    gemini.GeminiProvider("k", "m", client=client).classify_question({"questionNumber": 1, "questionEn": "q"}, "2020-10-11", [])
    assert waits == [20.0]


class ConnectError(Exception):
    pass


def test_dropped_connections_are_retried_with_a_longer_wait(monkeypatch):
    waits = []
    monkeypatch.setattr(gemini, "_sleep", waits.append)
    client = type("C", (), {"models": Models([ConnectError(), ConnectError(), TAG])})()
    p = gemini.GeminiProvider("k", "m", client=client)
    assert p.classify_question({"questionNumber": 1, "questionEn": "q"}, "2020-10-11", [])["subject"] == "History"
    assert client.models.calls == 3 and waits == [10.0, 20.0]
