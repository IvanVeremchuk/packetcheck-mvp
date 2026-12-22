"""One running check per account, so that many checks sent at once cannot share one charge."""
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
import requests

import main
from test_charging import FOUND, OPINION, analyze, clerk, client, scan  # noqa: F401  (fixtures and helpers)

BUSY = "You already have a check running. Wait for it to finish."


@pytest.fixture
def slow_lookup(monkeypatch):
    """The first lookup waits until the test lets it go on."""
    started, go_on = threading.Event(), threading.Event()

    def lookup(ip):
        started.set()
        go_on.wait(3)
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    yield started, go_on
    go_on.set()


@pytest.mark.parametrize("run", [analyze, scan])
def test_twenty_at_once_give_one_answer_and_one_charge(clerk, client, slow_lookup, run):
    _, go_on = slow_lookup
    refused = threading.Semaphore(0)

    def send(_):
        r = run(client)
        if r.status_code == 409:
            refused.release()
        return r
    with ThreadPoolExecutor(20) as pool:
        replies = pool.map(send, range(20))
        for _ in range(19):
            refused.acquire(timeout=0.2)
        go_on.set()
        replies = list(replies)
    assert sorted(r.status_code for r in replies) == [200] + [409] * 19
    assert {r.json()["detail"] for r in replies if r.status_code == 409} == {BUSY}
    assert clerk.metadata["analyses_count"] == 1


@pytest.mark.parametrize("first, second", [(analyze, scan), (scan, analyze)])
def test_the_two_kinds_share_the_one_place(clerk, client, slow_lookup, first, second):
    started, go_on = slow_lookup
    with ThreadPoolExecutor(1) as pool:
        running = pool.submit(first, client)
        assert started.wait(3)
        assert second(client).status_code == 409
        go_on.set()
        assert running.result().status_code == 200
    assert second(client).status_code == 200
    assert clerk.metadata["analyses_count"] == 2


def test_another_account_is_not_held_up(clerk, client, slow_lookup):
    started, go_on = slow_lookup
    with ThreadPoolExecutor(2) as pool:
        running = pool.submit(analyze, client)
        assert started.wait(3)
        main.app.dependency_overrides[main.verify_clerk_token] = lambda: "user_2"
        other = pool.submit(analyze, client)
        go_on.set()
        assert running.result().status_code == other.result().status_code == 200


def boom(*args, **kwargs):
    raise RuntimeError("boom")


def timed_out(*args, **kwargs):
    raise requests.Timeout("timed out")


@pytest.mark.parametrize("name, broken, first", [
    ("explain_scan", timed_out, scan),
    ("explain_scan", boom, scan),
    ("check_ip_abuse", timed_out, analyze),
    ("extract_ips", boom, analyze),
    ("reserve_usage", boom, analyze),
    ("reserve_usage", boom, scan),
    ("commit_usage", boom, analyze),
    ("commit_usage", boom, scan),
])
def test_the_next_check_works_after_a_failed_one(clerk, client, monkeypatch, name, broken, first):
    with monkeypatch.context() as patched:
        patched.setattr(main, name, broken)
        first(client)
    assert clerk.writes == 0
    assert analyze(client).status_code == 200
    assert scan(client).status_code == 200


def test_the_next_check_works_after_a_refused_one(clerk, client):
    clerk.metadata["analyses_count"] = main.FREE_TIER_LIMIT
    assert analyze(client).status_code == 403
    clerk.buy_pack()
    assert analyze(client).status_code == 200
