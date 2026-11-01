import json
from unittest.mock import MagicMock, patch

import utils

GOOD = json.dumps({"verdict": "alert", "headline": "h", "summary": "s", "items": [], "next_steps": []})


def reply(content, finish_reason="stop"):
    resp = MagicMock()
    resp.raise_for_status = lambda: None
    resp.json.return_value = {
        "choices": [{"message": {"content": content}, "finish_reason": finish_reason}],
        "usage": {"completion_tokens": 10},
    }
    return resp


def run(*replies):
    with patch("utils.requests.post", side_effect=list(replies)) as post:
        out = utils.explain_scan("#PACKETCHECK v1 os=macos", [], [])
    return out, [c.kwargs["json"] for c in post.call_args_list]


def test_first_call_keeps_thinking_low_and_skips_temperature_for_claude():
    out, payloads = run(reply(GOOD))
    assert out["verdict"] == "alert"
    assert payloads[0]["model"] == utils.OPENROUTER_MODEL
    assert payloads[0]["reasoning"]["effort"] == "low"
    assert "temperature" not in payloads[0]
    assert payloads[0]["response_format"] == {"type": "json_object"}


def test_empty_answer_is_retried_without_thinking():
    out, payloads = run(reply("", "length"), reply(GOOD))
    assert out["verdict"] == "alert"
    assert [p["reasoning"]["effort"] for p in payloads] == ["low", "none"]


def test_falls_back_to_the_second_model():
    out, payloads = run(reply(None, "length"), reply("not json"), reply(GOOD))
    assert out["verdict"] == "alert"
    assert out["model"] == utils.OPENROUTER_FALLBACK_MODEL
    assert payloads[2]["model"] == utils.OPENROUTER_FALLBACK_MODEL
    assert "reasoning" not in payloads[2]


def test_reply_as_a_list_of_parts_is_read():
    out, _ = run(reply([{"type": "text", "text": GOOD}]))
    assert out["verdict"] == "alert"


def test_all_attempts_failing_raises_with_the_reason():
    try:
        run(reply("", "length"), reply(""), reply("", "length"))
    except utils.AIError as error:
        assert "empty answer" in str(error)
    else:
        raise AssertionError("expected AIError")
