"""The AI scan says what it did not check: addresses left out, lookups that failed, IPv6, a cut report."""
import pytest
import requests

import main
import utils
from test_charging import FOUND, OPINION, clerk, client  # noqa: F401  (fixtures)


def report(v4=0, v6=0):
    lines = [f"  TCP  192.168.1.5:50000  45.137.21.{n}:443  ESTABLISHED  900" for n in range(1, v4 + 1)]
    lines += [f"  TCP  [2001:4860::5]:50000  [2607:f8b0:4005::{n:x}]:443  ESTABLISHED  900" for n in range(1, v6 + 1)]
    return "\n".join(["Active Connections"] + lines)


def scan(client, text, **more):
    return client.post("/scan", json={"report_text": text, **more}).json()


@pytest.mark.parametrize("v4, expected", [
    (0, {"found": 0, "checked": 0, "failed": 0, "ipv6": 0}),
    (12, {"found": 12, "checked": 12, "failed": 0, "ipv6": 0}),
    (40, {"found": 40, "checked": 12, "failed": 0, "ipv6": 0}),
])
def test_addresses_over_the_limit_are_counted(clerk, client, v4, expected):
    assert scan(client, report(v4))["lookups"] == expected


def test_an_ipv6_only_report_says_how_many_were_not_checked(clerk, client):
    body = scan(client, report(0, 3))
    assert body["ip_reputation"] == []
    # the three remote addresses and the computer's own
    assert body["lookups"] == {"found": 0, "checked": 0, "failed": 0, "ipv6": 4}


def test_failed_lookups_are_counted(clerk, client, monkeypatch):
    def fail(ip):
        if ip.endswith(".1"):
            return FOUND
        if ip.endswith(".2"):
            return {}
        raise requests.Timeout("timed out")
    monkeypatch.setattr(main, "check_ip_abuse", fail)
    assert scan(client, report(14))["lookups"] == {"found": 14, "checked": 1, "failed": 11, "ipv6": 0}


def test_without_a_lookup_service_nothing_counts_as_checked(clerk, client, monkeypatch):
    monkeypatch.delenv("ABUSE_IP_KEY")
    assert scan(client, report(3))["lookups"] == {"found": 3, "checked": 0, "failed": 3, "ipv6": 0}


@pytest.mark.parametrize("text, count", [
    ("[2607:f8b0:4005:805::200e]:443", 1),                      # Windows, ss, lsof
    ("tcp6 0 0 2607:f8b0:4005:805::200e:443 ESTABLISHED", 1),   # Linux netstat
    ("tcp6 2607:f8b0:4005:805:1:2:3:4:443", 1),                 # the same, address written in full
    ("tcp6 2607:f8b0:4005:805::200e.443", 1),                   # macOS netstat
    ("tcp6 0 0 2607:f8b0::1:50001 2a00:1450::5:443\ntcp6 0 0 2607:f8b0::1:50002 2a00:1450::5:443", 2),
    ("tcp6 0 0 2607:f8b0:4005:8.50001 2a00:1450:4001:.443 ESTABLISHED", 2),  # cut short by netstat on a Mac
    ("20:01:02 tcp ::ffff:45.137.21.9:443", 0),
    ("2607:f8b0::1 and 2607:F8B0:0::1", 1),                     # one address written twice
    ("[::1]:80 [fe80::1%en0]:80 [::]:135 fd00::1 2001:db8::1", 0),
    ("12:01:02 aa:bb:cc:dd:ee:ff C:\\Windows ::", 0),
])
def test_public_ipv6_addresses_are_counted(text, count):
    assert utils.count_ipv6(text) == count


@pytest.mark.parametrize("sent, long, cut", [({}, False, False), ({"report_cut": True}, False, True), ({}, True, True)])
def test_a_cut_report_is_said_to_the_visitor_and_to_the_model(clerk, client, monkeypatch, sent, long, cut):
    seen = {}

    def explain(text, findings, reputation, coverage=""):
        seen["coverage"] = coverage
        return dict(OPINION)
    monkeypatch.setattr(main, "explain_scan", explain)
    text = report(1) + ("\nx" * main.MAX_SCAN_CHARS if long else "")
    assert scan(client, text, **sent)["report_cut"] is cut
    assert ("only its first part" in seen["coverage"]) is cut


def test_the_model_is_told_what_was_not_checked(clerk, client, monkeypatch):
    seen = {}

    def chat(messages, **kwargs):
        seen["text"] = messages[1]["content"]
        return {"headline": "h"}, "model", {}
    monkeypatch.setattr(main, "explain_scan", utils.explain_scan)
    monkeypatch.setattr(utils, "_chat", chat)
    scan(client, report(40, 2))
    assert "28 public IPv4 and 3 public IPv6 addresses in the report were not checked" in seen["text"]
