from utils import extract_ips


def test_only_public_addresses_are_looked_up():
    text = (
        "0.0.0.0 10.0.0.5 127.0.0.1 172.20.1.1 192.168.1.4 169.254.1.1 "
        "192.0.2.45 198.51.100.23 203.0.113.66 224.0.0.251 999.1.1.1 "
        "149.154.175.55 8.8.8.8 149.154.175.55"
    )
    assert extract_ips(text) == ["149.154.175.55", "8.8.8.8"]
