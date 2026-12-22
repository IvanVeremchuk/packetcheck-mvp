"""When a check is charged, and what happens to an account that changes while a check is running.

Clerk is a small in-memory fake that merges metadata the way its PATCH /metadata endpoint does.
AbuseIPDB and the AI model are fakes too, so nothing here calls a paid service.
"""
from unittest.mock import MagicMock

import pytest
import requests
from fastapi.testclient import TestClient

import main

LOG = "Failed password for root from 45.137.21.9 port 22\nFailed password for root from 8.8.8.8 port 22"
MONTH = main.datetime.utcnow().strftime("%Y-%m")
OPINION = {"verdict": "clear", "headline": "h", "summary": "s", "items": [], "next_steps": []}
FOUND = {"data": {"abuseConfidenceScore": 10, "countryCode": "NL"}}


class FakeClerk:
    def __init__(self):
        self.metadata = {"plan": "free", "credits": 0, "analyses_month": MONTH, "analyses_count": 0}
        self.before_write = None
        self.writes = 0

    def get(self, url, **kwargs):
        reply = MagicMock(status_code=200)
        reply.json.return_value = {"public_metadata": dict(self.metadata)}
        return reply

    def patch(self, url, json=None, **kwargs):
        if self.before_write:
            hook, self.before_write = self.before_write, None
            hook()
        self.writes += 1
        self.metadata.update(json["public_metadata"])
        return MagicMock(status_code=200)

    def buy_pack(self):
        """What the Stripe webhook does: it only adds an entry for the new pack."""
        self.metadata["packs"] = {**self.metadata.get("packs", {}), f"pack{len(self.metadata.get('packs', {}))}": 10}

    def credits_left(self):
        return self.metadata.get("credits", 0) + sum(self.metadata.get("packs", {}).values()) - self.metadata.get("credits_used", 0)


@pytest.fixture
def clerk(monkeypatch):
    fake = FakeClerk()
    monkeypatch.setenv("CLERK_SECRET_KEY", "test")
    monkeypatch.setenv("ABUSE_IP_KEY", "test")
    monkeypatch.setattr(main.requests, "get", fake.get)
    monkeypatch.setattr(main.requests, "patch", fake.patch)
    monkeypatch.setattr(main, "check_ip_abuse", lambda ip: FOUND)
    monkeypatch.setattr(main, "explain_scan", lambda *args: dict(OPINION))
    main.app.dependency_overrides[main.verify_clerk_token] = lambda: "user_1"
    yield fake
    main.app.dependency_overrides.clear()


@pytest.fixture
def client():
    return TestClient(main.app, raise_server_exceptions=False)


def analyze(client, text=LOG):
    return client.post("/analyze", json={"log_text": text})


def scan(client):
    return client.post("/scan", json={"report_text": "TCP 192.168.1.24:49812 45.137.21.9:4444 ESTABLISHED"})


# ---- the server log check is charged only for a delivered result

def test_log_check_with_a_result_uses_one_check(clerk, client):
    r = analyze(client)
    assert r.status_code == 200
    assert [row["ip"] for row in r.json()] == ["45.137.21.9", "8.8.8.8"]
    assert clerk.metadata["analyses_count"] == 1


def test_log_without_addresses_is_free(clerk, client):
    r = analyze(client, "nothing here but 192.168.1.4")
    assert (r.status_code, r.json()) == (200, [])
    assert clerk.writes == 0


@pytest.mark.parametrize("error", [requests.Timeout("timed out"), requests.HTTPError("429"), ValueError("bad JSON")])
def test_log_check_is_free_when_every_lookup_fails(clerk, client, monkeypatch, error):
    def fail(ip):
        raise error
    monkeypatch.setattr(main, "check_ip_abuse", fail)
    r = analyze(client)
    assert r.status_code == 200
    assert all(row["error"] for row in r.json())
    assert clerk.writes == 0


def test_log_check_is_free_when_lookups_return_no_data(clerk, client, monkeypatch):
    monkeypatch.setattr(main, "check_ip_abuse", lambda ip: {})
    r = analyze(client)
    assert all(row["error"] for row in r.json())
    assert clerk.writes == 0


def test_log_check_is_free_when_the_lookup_service_is_not_set_up(clerk, client, monkeypatch):
    monkeypatch.delenv("ABUSE_IP_KEY")
    assert analyze(client).status_code == 500
    assert clerk.writes == 0


def test_log_check_with_one_good_lookup_uses_one_check(clerk, client, monkeypatch):
    def one_fails(ip):
        if ip == "8.8.8.8":
            raise requests.Timeout("timed out")
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", one_fails)
    assert analyze(client).status_code == 200
    assert clerk.metadata["analyses_count"] == 1


def test_log_check_is_refused_when_nothing_is_left(clerk, client):
    clerk.metadata["analyses_count"] = main.FREE_TIER_LIMIT
    assert analyze(client).status_code == 403
    assert clerk.writes == 0


# ---- a purchase made while a check is running is kept

@pytest.mark.parametrize("run", [analyze, scan])
@pytest.mark.parametrize("used, credits, left_after", [
    (0, 0, 10),  # paid by the monthly allowance
    (3, 1, 10),  # paid by the last old credit
])
def test_pack_bought_during_a_check_keeps_its_credits(clerk, client, monkeypatch, run, used, credits, left_after):
    clerk.metadata.update(analyses_count=used, credits=credits)
    bought = []

    def lookup(ip):
        if not bought:
            bought.append(True)
            clerk.buy_pack()
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    assert run(client).status_code == 200
    assert bought
    assert clerk.credits_left() == left_after


@pytest.mark.parametrize("run", [analyze, scan])
def test_pack_bought_at_the_moment_of_charging_keeps_its_credits(clerk, client, run):
    clerk.metadata.update(analyses_count=3, credits=1)
    clerk.before_write = clerk.buy_pack
    assert run(client).status_code == 200
    assert clerk.credits_left() == 10


def test_pro_bought_during_a_check_is_kept(clerk, client):
    clerk.before_write = lambda: clerk.metadata.update(plan="pro")
    assert scan(client).status_code == 200
    assert clerk.metadata["plan"] == "pro"


# ---- the numbers returned and the odd cases

def test_scan_reports_the_credits_left(clerk, client):
    clerk.metadata.update(analyses_count=3, credits=10, credits_used=4)
    assert scan(client).json()["usage"] == {"plan": "free", "monthly_left": 0, "credits": 5}


def test_all_bought_credits_used_means_nothing_is_left(clerk, client):
    clerk.metadata.update(analyses_count=3, credits=10, credits_used=10)
    assert scan(client).status_code == 403


def test_answer_is_still_delivered_when_the_charge_cannot_be_saved(clerk, client, monkeypatch):
    def down(*args, **kwargs):
        raise requests.Timeout("timed out")
    monkeypatch.setattr(main.requests, "patch", down)
    assert scan(client).status_code == 200
    assert analyze(client).status_code == 200


def test_unreadable_account_at_charging_time_does_not_reset_the_count(clerk, client, monkeypatch):
    clerk.metadata["analyses_count"] = 2

    def lookup(ip):
        monkeypatch.setattr(main.requests, "get", lambda *a, **k: MagicMock(status_code=503))
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    assert scan(client).status_code == 200
    assert clerk.metadata["analyses_count"] == 3
