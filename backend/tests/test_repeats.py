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


def ask_again(client, path, number=ONE):
    """What the page sends for "Try again": no text, only the number."""
    return client.post(path, json={"report_text": "", "log_text": "", "check_id": number, "repeat": True})


def left(reply):
    return json.loads(reply.headers["x-usage"]) if "x-usage" in reply.headers else reply.json()["usage"]


@both
@pytest.mark.parametrize("repeat", [send, ask_again])
def test_the_same_number_gives_the_same_answer_and_one_charge(clerk, client, runs, path, repeat):
    first, again = send(client, path, ONE), repeat(client, path, ONE)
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
    again = ask_again(client, path)  # nothing is left, but this one was already paid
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
        others = [pool.submit(again, client, path, ONE) for again in (send, ask_again)]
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
    monkeypatch.setattr(repeats, "_places", threading.BoundedSemaphore(1))
    monkeypatch.setattr(repeats, "MAX_WAIT_SECONDS", 0.3)
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(send, client, "/scan", ONE)
        assert started.wait(3)
        waiting = pool.submit(ask_again, client, "/scan")
        time.sleep(0.1)
        assert ask_again(client, "/scan").status_code == 425
        assert waiting.result().status_code == 425
        go_on.set()
        assert first.result().status_code == 200
    assert ask_again(client, "/scan").status_code == 200
    assert clerk.metadata["analyses_count"] == 1


# ---- the rule: asking again never runs or charges anything

def never_seen(client, path, monkeypatch):
    pass


def failed(client, path, monkeypatch):
    with monkeypatch.context() as broken:
        broken.setattr(main, "commit_usage", lambda *args: 1 / 0)
        assert send(client, path, ONE).status_code == 500


def cost_nothing(client, path, monkeypatch):
    with monkeypatch.context() as down:
        down.setattr(main, "check_ip_abuse", lambda ip: {})
        down.setattr(main, "explain_scan", lambda *args: {}["no answer"])
        send(client, path, ONE)


def too_long_ago(client, path, monkeypatch):
    send(client, path, ONE)
    now = time.monotonic()
    monkeypatch.setattr(repeats.time, "monotonic", lambda: now + repeats.KEEP_SECONDS + 1)


def restarted(client, path, monkeypatch):
    send(client, path, ONE)
    repeats._checks.clear()


def too_many_kept(client, path, monkeypatch):
    monkeypatch.setattr(repeats, "MAX_KEPT", 0)
    assert send(client, path, ONE).status_code == 200  # answered and charged as usual, only not kept


def other_account(client, path, monkeypatch):
    send(client, path, ONE)
    main.app.dependency_overrides[main.verify_clerk_token] = lambda: "user_2"


def other_kind(client, path, monkeypatch):
    send(client, "/scan" if path == "/analyze" else "/analyze", ONE)


def kept_with_others_in_between(client, path, monkeypatch):
    send(client, path, ONE)
    for other in BODIES:
        assert send(client, other, TWO).status_code == 200


@both
@pytest.mark.parametrize("before, status", [
    (never_seen, 404), (failed, 404), (cost_nothing, 404), (too_long_ago, 404), (restarted, 404),
    (too_many_kept, 404), (other_account, 404), (other_kind, 404), (kept_with_others_in_between, 200),
])
def test_asking_again_never_runs_or_charges_anything(clerk, client, runs, monkeypatch, path, before, status):
    before(client, path, monkeypatch)
    account, looked_up, writes = dict(clerk.metadata), len(runs), clerk.writes
    monkeypatch.setattr(main, "explain_scan", lambda *args: pytest.fail("asked the AI"))
    for _ in range(3):
        assert ask_again(client, path).status_code == status
    assert (clerk.metadata, len(runs), clerk.writes) == (account, looked_up, writes)
    assert not main._running_checks


@both
def test_a_repeat_without_a_number_runs_nothing(clerk, client, runs, path):
    account = dict(clerk.metadata)
    assert client.post(path, json={**BODIES[path], "repeat": True}).status_code == 404
    assert (clerk.metadata, runs, clerk.writes) == (account, [], 0)


def test_many_answers_use_one_thread_and_stay_under_the_limit(clerk, client, monkeypatch):
    monkeypatch.setattr(repeats, "MAX_KEPT", 20)
    threads = threading.active_count()
    for n in range(60):
        clerk.metadata["analyses_count"] = 0
        assert send(client, "/scan", f"number-{n:04}").status_code == 200
    assert len(repeats._checks) == 20
    assert threading.active_count() <= threads + 1
    assert ask_again(client, "/scan", "number-0000").status_code == 200
    assert ask_again(client, "/scan", "number-0059").status_code == 404


def test_a_failed_check_is_not_kept_and_waiting_repeats_get_the_same_error(clerk, client, slow_lookup, monkeypatch):
    started, go_on = slow_lookup

    def broken(*args):
        raise ValueError("no answer")
    monkeypatch.setattr(main, "explain_scan", broken)
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(send, client, "/scan", ONE)
        assert started.wait(3)
        second = pool.submit(ask_again, client, "/scan")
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
def test_a_repeat_says_what_is_left_now(clerk, client, path):
    send(client, path, ONE)
    send(client, path, TWO)
    assert left(send(client, path, ONE))["monthly_left"] == 1


def test_an_answer_leaves_the_memory_by_itself(clerk, client, monkeypatch):
    assert repeats.KEEP_SECONDS == 600
    monkeypatch.setattr(repeats, "KEEP_SECONDS", 0)
    send(client, "/scan", ONE)
    deadline = time.time() + 8
    while repeats._checks and time.time() < deadline:
        time.sleep(0.05)
    assert not repeats._checks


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
