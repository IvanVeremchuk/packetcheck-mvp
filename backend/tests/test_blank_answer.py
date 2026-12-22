"""An AI answer with nothing in it is a failure, not a result."""
import json
from unittest.mock import MagicMock, patch

import pytest

from test_charging import clerk, client, scan  # noqa: F401  (fixtures and helpers)
import utils

REAL_EXPLAIN_SCAN = utils.explain_scan


def model_says(content):
    reply = MagicMock()
    reply.json.return_value = {"choices": [{"message": {"content": content}, "finish_reason": "stop"}]}
    return patch("utils.requests.post", return_value=reply)


@pytest.fixture(autouse=True)
def real_scan(clerk, monkeypatch):
    import main
    monkeypatch.setattr(main, "explain_scan", REAL_EXPLAIN_SCAN)
    monkeypatch.setattr(utils, "OPENROUTER_API_KEY", "test")


@pytest.mark.parametrize("content", [
    "", "   ", "{}", '{"verdict": "clear"}',
    json.dumps({"verdict": "clear", "headline": "", "summary": " ", "items": [], "next_steps": []}),
    json.dumps({"verdict": "clear", "headline": None, "summary": None, "items": [{}], "next_steps": None}),
])
def test_a_blank_answer_is_not_charged_and_says_so(clerk, client, content):
    with model_says(content):
        r = scan(client)
    assert r.status_code == 502
    assert "you were not charged" in r.json()["detail"]
    assert "empty answer" in r.json()["detail"]
    assert clerk.writes == 0


def test_a_blank_answer_is_asked_again_before_giving_up(clerk, client):
    good = json.dumps({"verdict": "clear", "headline": "Fine", "summary": "s", "items": [], "next_steps": []})
    replies = []
    for content in ("{}", good):
        reply = MagicMock()
        reply.json.return_value = {"choices": [{"message": {"content": content}}]}
        replies.append(reply)
    with patch("utils.requests.post", side_effect=replies):
        r = scan(client)
    assert (r.status_code, r.json()["headline"]) == (200, "Fine")
    assert clerk.metadata["analyses_count"] == 1


def test_missing_parts_are_left_empty_not_written_as_none(clerk, client):
    with model_says(json.dumps({"verdict": "review", "headline": "Look here", "summary": None})):
        assert scan(client).json()["summary"] == ""
