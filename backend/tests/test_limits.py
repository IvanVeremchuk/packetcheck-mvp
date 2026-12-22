"""How much one log check may cost, and that what was left out is said."""
import json

import pytest

import main
from test_charging import analyze, clerk, client  # noqa: F401  (fixtures and helpers)


def log_of(count):
    return "\n".join(f"Failed password for root from 45.137.21.{n}" for n in range(1, count + 1))


@pytest.fixture
def calls(monkeypatch):
    """Every address scores 51 plus its last number; both paid services are counted."""
    seen = {"lookups": [], "ai": []}

    def lookup(ip):
        seen["lookups"].append(ip)
        return {"data": {"abuseConfidenceScore": 50 + int(ip.split(".")[-1]), "totalReports": 5, "countryCode": "NL"}}

    def explain(ip, *args):
        seen["ai"].append(ip)
        return "why"
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    monkeypatch.setattr(main, "explain_ip_activity", explain)
    return seen


@pytest.mark.parametrize("found, checked", [(5, 5), (12, 12), (13, 12), (49, 12)])
def test_only_the_first_addresses_are_looked_up_and_the_answer_says_so(clerk, client, calls, found, checked):
    r = client.post("/analyze", json={"log_text": log_of(found)}, headers={"Origin": "https://packetcheck.net"})
    assert calls["lookups"] == [f"45.137.21.{n}" for n in range(1, checked + 1)]
    assert len(r.json()) == checked
    assert json.loads(r.headers["x-addresses"]) == {"found": found, "checked": checked}
    assert "x-addresses" in r.headers["access-control-expose-headers"].lower()
    assert clerk.metadata["analyses_count"] == 1


def test_only_the_highest_scores_get_an_ai_explanation(clerk, client, calls):
    rows = {row["ip"]: row for row in analyze(client, log_of(49)).json()}
    assert sorted(calls["ai"]) == ["45.137.21.10", "45.137.21.11", "45.137.21.12"]
    assert rows["45.137.21.12"]["ai_explanation"] == "why"
    assert "3 highest" in rows["45.137.21.1"]["ai_explanation"]


def test_a_low_score_gets_no_ai_call(clerk, client, calls, monkeypatch):
    monkeypatch.setattr(main, "check_ip_abuse", lambda ip: {"data": {"abuseConfidenceScore": 50, "totalReports": 5}})
    assert analyze(client, log_of(3)).json()[0]["ai_explanation"] is None
    assert calls["ai"] == []


def test_a_log_without_public_ipv4_addresses_says_zero_found(clerk, client, calls):
    r = analyze(client, "Failed password for root from 2001:4860:4860::8888")
    assert r.json() == []
    assert json.loads(r.headers["x-addresses"]) == {"found": 0, "checked": 0}
    assert clerk.writes == 0
