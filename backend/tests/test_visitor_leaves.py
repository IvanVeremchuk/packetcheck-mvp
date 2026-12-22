"""A visitor who closes the page: the check still ends, is charged (as /legal says), and frees the account."""
import json
import socket
import threading
import time

import pytest
import requests
import uvicorn

import main
from test_charging import FOUND, LOG, clerk  # noqa: F401  (fixture)

REAL_POST = requests.post


@pytest.fixture
def address(clerk):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(main.app, port=port, log_level="error"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.01)
    yield "127.0.0.1", port
    server.should_exit = True
    thread.join(5)


@pytest.mark.parametrize("path, body", [
    ("/analyze", {"log_text": LOG}),
    ("/scan", {"report_text": "TCP 192.168.1.24:49812 45.137.21.9:4444 ESTABLISHED"}),
])
def test_a_visitor_who_leaves_is_charged_and_does_not_block_the_account(clerk, address, monkeypatch, path, body):
    started, go_on = threading.Event(), threading.Event()

    def lookup(ip):
        started.set()
        go_on.wait(5)
        return FOUND
    monkeypatch.setattr(main, "check_ip_abuse", lookup)
    url = f"http://{address[0]}:{address[1]}{path}"
    data = json.dumps(body).encode()

    visitor = socket.create_connection(address)
    head = f"POST {path} HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: {len(data)}\r\n\r\n"
    visitor.sendall(head.encode() + data)
    assert started.wait(5)
    visitor.close()

    assert REAL_POST(url, json=body, timeout=5).status_code == 409  # the check they left is still running
    go_on.set()
    deadline = time.time() + 5
    while main._running_checks and time.time() < deadline:
        time.sleep(0.01)
    assert clerk.metadata["analyses_count"] == 1
    assert REAL_POST(url, json=body, timeout=5).status_code == 200
