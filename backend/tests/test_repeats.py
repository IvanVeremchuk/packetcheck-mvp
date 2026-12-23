"""One check number is run and charged once, however often it is sent."""
import json
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
import requests

import main
import repeats
from test_charging import FOUND, LOG, OPINION, clerk, client  # noqa: F401  (fixtures)
from test_one_at_a_time import BUSY, slow_lookup  # noqa: F401  (fixture)
from test_visitor_leaves import REAL_POST, address  # noqa: F401  (fixture)

ONE, TWO = "11111111-aaaa", "22222222-bbbb"
BODIES = {"/analyze": {"log_text": LOG}, "/scan": {"report_text": "TCP 192.168.1.24:49812 45.137.21.9:4444 ESTABLISHED"}}
both = pytest.mark.parametrize("path", BODIES)


@pytest.fixture(autouse=True)
def nothing_kept():
    repeats._checks.clear()
    yield
    repeats._checks.clear()


@pytest.fixture
def runs(monkeypatch):
    """Counts how often the address that both texts hold was really looked up."""
    seen = []
    monkeypatch.setattr(main, "check_ip_abuse", lambda ip: (ip == "45.137.21.9" and seen.append(ip)) or FOUND)
    return seen


def send(client, path, number=None, **more):
    return client.post(path, json={**BODIES[path], **({"check_id": number} if number else {}), **more})


def left(reply):
    return json.loads(reply.headers["x-usage"]) if "x-usage" in reply.headers else reply.json()["usage"]


@both
def test_the_same_number_gives_the_same_answer_and_one_charge(clerk, client, runs, path):
    first, again = send(client, path, ONE), send(client, path, ONE)
    assert first.status_code == again.status_code == 200
    assert first.json() == again.json()
    assert first.headers.get("x-addresses") == again.headers.get("x-addresses")
    assert left(first) == left(again) == {"plan": "free", "monthly_left": 2, "credits": 0}
    assert clerk.metadata["analyses_count"] == 1
    assert len(runs) == 1


@both
def test_a_new_number_or_no_number_is_a_new_check(clerk, client, runs, path):
    for number in (ONE, TWO, None, None):
        clerk.metadata["credits"] = 10
        assert send(client, path, number).status_code == 200
    assert clerk.metadata["analyses_count"] == 3
    assert clerk.metadata["credits_used"] == 1
    assert len(repeats._checks) == 2  # answers without a number are not kept


@both
def test_the_last_credit_of_a_pack_is_used_once_and_the_answer_can_still_be_repeated(clerk, client, path):
    clerk.metadata.update(analyses_count=3, packs={"a": 10}, credits_used=9)
    assert left(send(client, path, ONE))["credits"] == 0
    again = send(client, path, ONE)  # nothing is left, but this one was already paid
    assert again.status_code == 200
    assert left(again)["credits"] == 0
    assert clerk.metadata["credits_used"] == 10
    assert send(client, path, TWO).status_code == 403


@both
def test_repeats_while_the_first_runs_wait_for_it(clerk, client, slow_lookup, path):
    started, go_on = slow_lookup
    with ThreadPoolExecutor(3) as pool:
        first = pool.submit(send, client, path, ONE)
        assert started.wait(3)
        others = [pool.submit(send, client, path, ONE) for _ in range(2)]
        time.sleep(0.1)
        assert not any(o.done() for o in others)
        assert send(client, path, TWO).json()["detail"] == BUSY  # another check still has to wait its turn
        go_on.set()
        replies = [f.result() for f in (first, *others)]
    assert [r.status_code for r in replies] == [200] * 3
    assert replies[0].json() == replies[1].json() == replies[2].json()
    assert clerk.metadata["analyses_count"] == 1
    assert not main._running_checks


def test_only_a_few_repeats_may_wait_and_not_forever(clerk, client, slow_lookup, monkeypatch):
    started, go_on = slow_lookup
    monkeypatch.setattr(repeats, "MAX_WAITING", 1)
    monkeypatch.setattr(repeats, "MAX_WAIT_SECONDS", 0.3)
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(send, client, "/scan", ONE)
        assert started.wait(3)
        waiting = pool.submit(send, client, "/scan", ONE)
        time.sleep(0.1)
        refused = send(client, "/scan", ONE)
        assert (refused.status_code, refused.json()["detail"]) == (409, BUSY)
        assert waiting.result().status_code == 409
        go_on.set()
        assert first.result().status_code == 200
    assert send(client, "/scan", ONE).status_code == 200
    assert clerk.metadata["analyses_count"] == 1


def test_a_failed_check_is_not_kept_and_waiting_repeats_get_the_same_error(clerk, client, slow_lookup, monkeypatch):
    started, go_on = slow_lookup

    def broken(*args):
        raise ValueError("no answer")
    monkeypatch.setattr(main, "explain_scan", broken)
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(send, client, "/scan", ONE)
        assert started.wait(3)
        second = pool.submit(send, client, "/scan", ONE)
        time.sleep(0.1)
        go_on.set()
        assert first.result().status_code == second.result().status_code == 502
        assert "not charged" in second.result().json()["detail"]
    assert clerk.writes == 0
    monkeypatch.setattr(main, "explain_scan", lambda *args: dict(OPINION))
    assert send(client, "/scan", ONE).status_code == 200
    assert clerk.metadata["analyses_count"] == 1


def test_a_log_check_that_cost_nothing_is_done_again(clerk, client, monkeypatch):
    def down(ip):
        raise requests.Timeout("timed out")
    monkeypatch.setattr(main, "check_ip_abuse", down)
    assert "error" in send(client, "/analyze", ONE).json()[0]
    monkeypatch.setattr(main, "check_ip_abuse", lambda ip: FOUND)
    assert "error" not in send(client, "/analyze", ONE).json()[0]
    assert clerk.metadata["analyses_count"] == 1


@both
def test_an_answer_belongs_to_one_account(clerk, client, runs, path):
    send(client, path, ONE)
    main.app.dependency_overrides[main.verify_clerk_token] = lambda: "user_2"
    send(client, path, ONE)
    assert len(runs) == 2


def test_a_scan_number_does_not_open_a_log_answer(clerk, client, runs):
    assert isinstance(send(client, "/analyze", ONE).json(), list)
    assert send(client, "/scan", ONE).json()["headline"] == "h"
    assert clerk.metadata["analyses_count"] == 2


@both
def test_a_repeat_says_what_is_left_now(clerk, client, path):
    send(client, path, ONE)
    send(client, path, TWO)
    assert left(send(client, path, ONE))["monthly_left"] == 1


@both
def test_an_answer_is_forgotten_after_its_time(clerk, client, runs, monkeypatch, path):
    assert repeats.KEEP_ANSWER_SECONDS == 600
    monkeypatch.setattr(repeats, "KEEP_ANSWER_SECONDS", 0.1)
    send(client, path, ONE)
    deadline = time.time() + 3
    while repeats._checks and time.time() < deadline:
        time.sleep(0.01)
    assert not repeats._checks  # gone by itself, without another request
    send(client, path, ONE)
    assert len(runs) == 2


@pytest.mark.parametrize("number", ["short", "x" * 65, "with space 1", "<b>12345678"])
def test_odd_numbers_are_refused_without_a_charge(clerk, client, number):
    assert send(client, "/scan", number).status_code == 422
    assert clerk.writes == 0


def test_nothing_of_a_check_is_printed(clerk, client, capfd):
    for _ in range(2):
        for path in BODIES:
            send(client, path, ONE)
    out, err = capfd.readouterr()
    assert ONE not in out + err and "45.137.21.9" not in out + err


def test_the_health_page_tells_the_page_it_can_repeat(client):
    body = client.get("/").json()
    assert body == {"message": "PacketCheck API is running", "repeat_minutes": 10, "server": repeats.SERVER}
    assert len(repeats.SERVER) == 16


@both
def test_a_connection_cut_in_the_middle_costs_one_check(clerk, address, monkeypatch, path):
    """Over a real connection: cut while the check runs, sent again at once, and once more at the end."""
    started, go_on = threading.Event(), threading.Event()

    def lookup(ip):
        started.set()
        go_on.wait(5)
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    body = {**BODIES[path], "check_id": ONE}
    data = json.dumps(body).encode()
    visitor = socket.create_connection(address)
    head = f"POST {path} HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: {len(data)}\r\n\r\n"
    visitor.sendall(head.encode() + data)
    assert started.wait(5)
    visitor.close()

    url = f"http://{address[0]}:{address[1]}{path}"
    with ThreadPoolExecutor(1) as pool:
        again = pool.submit(REAL_POST, url, json=body, timeout=5)
        time.sleep(0.1)
        go_on.set()
        assert again.result().status_code == 200
    assert REAL_POST(url, json=body, timeout=5).json() == again.result().json()
    assert clerk.metadata["analyses_count"] == 1
