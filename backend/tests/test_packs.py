"""Credits: one entry per pack bought, plus the older total."""
import pytest

import main
from test_charging import clerk, client, scan  # noqa: F401  (fixtures)


@pytest.mark.parametrize("metadata, left", [
    ({}, 0),
    ({"credits": 10, "credits_used": 4}, 6),                                      # bought before "packs"
    ({"packs": {"a": 10, "b": 10}}, 20),
    ({"credits": 10, "packs": {"a": 10}, "credits_used": 13}, 7),
    ({"packs": {"a": 10}, "credits_used": 12}, 0),
    ({"packs": None, "credits": 5}, 5),
    ({"packs": ["a"], "credits": 5}, 5),
    ({"packs": {"a": 10, "b": None, "c": "10", "d": -10, "e": True}}, 10),        # odd values count as nothing
])
def test_credits_left(metadata, left):
    assert main._allowance(metadata)["credits"] == left


def test_a_check_can_be_paid_from_a_pack_and_leaves_the_packs_alone(clerk, client):
    clerk.metadata.update(analyses_count=3, packs={"a": 10, "b": 10})
    assert scan(client).json()["usage"]["credits"] == 19
    assert clerk.metadata["packs"] == {"a": 10, "b": 10}
    assert clerk.metadata["credits_used"] == 1


def test_used_up_packs_do_not_pay(clerk, client):
    clerk.metadata.update(analyses_count=3, packs={"a": 10}, credits_used=10)
    assert scan(client).status_code == 403
