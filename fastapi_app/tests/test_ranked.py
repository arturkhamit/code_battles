# ruff: noqa: S101, S106
"""Ranked battles (matchmaking): auto-start, no-show cancel, forfeit. Timers are shortened
through the settings; Django is the fake from fake_django.py."""

import asyncio

import pytest

from core.config import settings
from services import battle_flow

from .conftest import next_id
from .test_ws_battle import _eventually

pytestmark = pytest.mark.usefixtures("server")


@pytest.fixture(autouse=True)
def short_timers(monkeypatch):
    monkeypatch.setattr(settings, "RANKED_NOSHOW_SECONDS", 1.0)
    monkeypatch.setattr(settings, "RANKED_FORFEIT_SECONDS", 1.0)


def ranked_battle(server, n=2, **kwargs):
    users = [next_id() for _ in range(n)]
    battle = server.battle(users[0], ranked=True, max_participants=n, **kwargs)
    server.fake.seat(battle, *users)
    return battle, users


async def arrive(server, battle, user):
    ws = await server.connect(battle, user)
    assigned = await ws.wait_for("role_assigned")
    return ws, assigned


async def test_everybody_arrives_and_the_battle_starts_without_the_start_button(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, assigned = await arrive(server, battle, a)
    assert assigned["data"]["ranked"] is True and assigned["data"]["task_id"] is None  # no head start
    ws_b, _ = await arrive(server, battle, b)

    started = await ws_a.wait_for("battle_started")
    await ws_b.wait_for("battle_started")
    assert 0 < started["data"]["remaining_seconds"] <= 60 and started["data"]["task_id"] == 1
    assert server.fake.battles[battle]["status"] == "active"
    await asyncio.sleep(1.5)  # the no-show timer is off once the battle runs
    assert battle not in server.fake.deleted
    assert "match_cancelled" not in ws_a.events()


async def test_a_player_cannot_start_a_ranked_battle_by_hand(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)  # the creator, and Django has both players seated
    await ws_a.send(action="start_battle_request")
    refused = await ws_a.wait_for("error")
    assert refused["data"]["code"] == "forbidden"
    assert server.fake.battles[battle]["status"] == "pending"

    ws_b, _ = await arrive(server, battle, b)
    await ws_b.wait_for("battle_started")


async def test_ffa_of_three_waits_for_the_third_player(server):
    battle, (a, b, c) = ranked_battle(server, n=3, type="group")
    ws_a, _ = await arrive(server, battle, a)
    ws_b, _ = await arrive(server, battle, b)
    await asyncio.sleep(0.3)
    assert server.fake.battles[battle]["status"] == "pending"
    ws_c, _ = await arrive(server, battle, c)
    await ws_a.wait_for("battle_started")


async def test_nobody_else_comes_and_the_match_is_cancelled(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)

    cancelled = await ws_a.wait_for("match_cancelled", timeout=5)
    assert cancelled["data"] == {"reason": "opponent_no_show"}
    await _eventually(lambda: battle in server.fake.deleted)
    assert server.fake.absent[battle] == [str(b)]  # the one who came does not wait
    assert "battle_started" not in ws_a.events()


async def test_a_player_who_left_before_the_start_does_not_count_and_may_return(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)
    await ws_a.close()
    await _eventually(lambda: (battle, a) in server.fake.left)
    assert a in server.fake.battles[battle]["parts"]  # the seat is kept

    ws_a2, _ = await arrive(server, battle, a)
    ws_b, _ = await arrive(server, battle, b)
    await ws_b.wait_for("battle_started")


async def test_leaving_a_running_battle_forfeits_after_the_timer(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)
    ws_b, _ = await arrive(server, battle, b)
    await ws_b.wait_for("battle_started")

    await ws_a.close()
    done = await ws_b.wait_for("battle_finished", timeout=5)
    assert done["data"] == {"winner_id": b, "winner_username": f"user{b}", "reason": "forfeit"}
    await _eventually(lambda: (battle, b) in server.fake.finishes)


async def test_returning_before_the_timer_cancels_the_forfeit(server, monkeypatch):
    monkeypatch.setattr(settings, "RANKED_FORFEIT_SECONDS", 1.5)
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)
    ws_b, _ = await arrive(server, battle, b)
    await ws_b.wait_for("battle_started")

    await ws_a.close()
    await _eventually(lambda: (battle, a) in server.fake.left)
    ws_a2, _ = await arrive(server, battle, a)
    await asyncio.sleep(2.0)
    assert "battle_finished" not in ws_b.events()
    assert all(f[0] != battle for f in server.fake.finishes)


async def test_ffa_forfeit_ends_only_when_one_player_is_left(server):
    battle, (a, b, c) = ranked_battle(server, n=3, type="group")
    sockets = [(await arrive(server, battle, u))[0] for u in (a, b, c)]
    await sockets[2].wait_for("battle_started")

    await sockets[0].close()
    await asyncio.sleep(2.0)
    assert "battle_finished" not in sockets[2].events()  # two still play

    await sockets[1].close()
    done = await sockets[2].wait_for("battle_finished", timeout=5)
    assert done["data"]["winner_id"] == c and done["data"]["reason"] == "forfeit"


async def test_unranked_battle_has_no_autostart_and_no_forfeit(server):
    a, b = next_id(), next_id()
    battle = server.battle(a)
    ws_a, assigned = await arrive(server, battle, a)
    assert assigned["data"]["ranked"] is False
    ws_b, _ = await arrive(server, battle, b)
    await asyncio.sleep(1.5)
    assert server.fake.battles[battle]["status"] == "pending" and battle not in server.fake.deleted

    await ws_a.send(action="start_battle_request")
    await ws_b.wait_for("battle_started")
    await ws_a.close()
    await asyncio.sleep(2.0)
    assert "battle_finished" not in ws_b.events()


async def test_forfeit_clocks_are_rearmed_when_a_player_returns_after_a_restart(server):
    battle, (a, b) = ranked_battle(server)
    ws_a, _ = await arrive(server, battle, a)
    ws_b, _ = await arrive(server, battle, b)
    await ws_b.wait_for("battle_started")
    await ws_a.close()
    await ws_b.close()
    # not a count: sockets that earlier tests left open may close now and arm timers of their own
    await _eventually(lambda: {(battle, a), (battle, b)} <= battle_flow._forfeits.keys())  # noqa: SLF001
    for timer in battle_flow._forfeits.values():  # noqa: SLF001
        timer.cancel()
    battle_flow._forfeits.clear()  # noqa: SLF001  (what a restart of this process does)

    ws_b2, _ = await arrive(server, battle, b)
    done = await ws_b2.wait_for("battle_finished", timeout=5)
    assert done["data"] == {"winner_id": b, "winner_username": f"user{b}", "reason": "forfeit"}
