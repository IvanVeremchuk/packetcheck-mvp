"""A score and a report count must never be read as calmer than they are."""
import json
from unittest.mock import patch

import pytest

import main
import utils
from test_charging import analyze, clerk, client, scan  # noqa: F401  (fixtures and helpers)


def lookup(**data):
    return lambda ip: {"data": {"countryCode": "NL", **data}}


@pytest.mark.parametrize("score, reports", [(0, 0), (0, 4), (1, 2), (50, 30)])
def test_log_check_returns_the_score_and_the_report_count(clerk, client, monkeypatch, score, reports):
    monkeypatch.setattr(main, "check_ip_abuse", lookup(abuseConfidenceScore=score, totalReports=reports))
    row = analyze(client).json()[0]
    assert (row["risk_score"], row["reports"]) == (score, reports)
    assert "error" not in row


def test_a_lookup_without_a_score_is_an_error_not_a_zero(clerk, client, monkeypatch):
    monkeypatch.setattr(main, "check_ip_abuse", lookup())
    assert all(row["error"] for row in analyze(client).json())
    assert clerk.writes == 0
    assert scan(client).json()["ip_reputation"] == []


def test_the_model_sees_reports_behind_a_score_of_zero():
    seen = {}

    def chat(messages, **kwargs):
        seen["text"] = messages[1]["content"]
        return {}, "model", {}
    rows = [
        {"ip": "8.8.8.8", "risk_score": 0, "reports": 4, "country": "US", "owner": "A"},
        {"ip": "9.9.9.9", "risk_score": 0, "reports": 0, "country": "US", "owner": "B"},
        {"ip": "1.1.1.1", "risk_score": 7, "reports": None, "country": "US", "owner": "C"},
    ]
    with patch("utils._chat", side_effect=chat):
        utils.explain_scan("report", [], rows)
    assert "8.8.8.8: abuse score 0 of 100, 4 reports in the last 90 days" in seen["text"]
    assert "9.9.9.9: abuse score 0 of 100, no reports in the last 90 days" in seen["text"]
    assert "1.1.1.1: abuse score 7 of 100, report count unknown" in seen["text"]


def test_the_model_is_not_told_that_a_zero_score_means_no_reports():
    assert 'score of 0 means "no reports"' not in utils.SCAN_SYSTEM_PROMPT


def test_the_log_explanation_gets_the_score(clerk, client, monkeypatch):
    monkeypatch.setattr(main, "check_ip_abuse", lookup(abuseConfidenceScore=80, totalReports=9))
    with patch("utils._chat", return_value=("text", "model", {})) as chat:
        assert analyze(client).json()[0]["ai_explanation"] == "text"
    assert "abuse score 80 of 100, 9 reports in the last 90 days" in chat.call_args.args[0][1]["content"]


# ---- the "checks left" line

def test_a_charged_log_check_returns_what_is_left(clerk, client):
    r = client.post("/analyze", json={"log_text": "from 8.8.8.8"}, headers={"Origin": "https://packetcheck.net"})
    assert json.loads(r.headers["x-usage"]) == {"plan": "free", "monthly_left": 2, "credits": 0}
    assert "x-usage" in r.headers["access-control-expose-headers"].lower()


def test_a_free_log_check_sends_no_new_count(clerk, client):
    assert "x-usage" not in analyze(client, "no addresses").headers
