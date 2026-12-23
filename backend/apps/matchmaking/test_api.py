# ruff: noqa: S101, S106
"""/api/matchmaking/queue/ and the matchmaking part of /api/ratings/me/."""

import redis
import pytest

from apps.battles.models import Battle, Participant
from apps.matchmaking import matchmaker, queue

pytestmark = pytest.mark.django_db

URL = "/api/matchmaking/queue/"


@pytest.fixture(autouse=True)
def _task(playable_task):
    return playable_task


@pytest.fixture
def as_user(api):
    def login(user):
        api.force_authenticate(user)
        return api

    return login


def test_the_queue_is_for_logged_in_users(api):
    for method in ("get", "post", "delete"):
        assert getattr(api, method)(URL).status_code == 401


def test_join_poll_and_leave(as_user, player):
    a = player(1300)
    api = as_user(a)

    first = api.post(URL, {"mode": "duel"}, format="json")
    assert first.status_code == 200
    assert first.json()["status"] == "searching" and first.json()["mode"] == "duel"

    polled = api.get(URL).json()
    assert polled["status"] == "searching" and polled["queue_size"] == 1 and polled["rating"] == 1300
    assert api.post(URL, {"mode": "duel"}, format="json").json()["status"] == "searching"

    assert api.delete(URL).json() == {"status": "idle"}
    assert api.get(URL).json() == {"status": "idle"}


@pytest.mark.parametrize("body", [{}, {"mode": "solo"}, {"mode": None}, {"mode": ["duel"]}, {"mode": ""}])
def test_join_rejects_a_bad_mode(as_user, player, body):
    response = as_user(player()).post(URL, body, format="json")
    assert response.status_code == 400 and "mode" in response.json()
    assert queue.size("duel") == queue.size("ffa") == 0


def test_two_players_get_matched_through_the_polls(api, player, mm_redis):
    a, b = player(1200), player(1210)
    for u in (a, b):
        api.force_authenticate(u)
        api.post(URL, {"mode": "duel"}, format="json")

    api.force_authenticate(a)
    body = api.get(URL).json()  # this poll runs the tick

    assert body["status"] == "matched"
    battle = Battle.objects.get(pk=body["battle_id"])
    assert (battle.ranked, battle.is_private) == (True, True)
    assert body["opponents"] == [{"username": b.username, "rating": 1210}]
    assert "invite_code" not in str(body)
    api.force_authenticate(b)
    mine = api.get(URL).json()
    assert (mine["status"], mine["battle_id"]) == ("matched", battle.pk)
    assert mine["opponents"][0]["username"] == a.username

    # a second poll must not create a second battle; leaving does not cancel a match
    assert Battle.objects.count() == 1
    deleted = api.delete(URL)
    assert deleted.status_code == 409 and deleted.json()["status"] == "matched"
    assert deleted.json()["battle_id"] == battle.pk
    # a player in a fresh ranked lobby cannot queue again
    again = api.post(URL, {"mode": "duel"}, format="json")
    assert again.status_code == 200 and again.json()["status"] == "matched"  # idempotent


def test_the_matched_status_goes_away_when_the_battle_is_over(as_user, player, mm_redis):
    a, b = player(), player()
    for u in (a, b):
        as_user(u).post(URL, {"mode": "duel"}, format="json")
    api = as_user(a)
    battle_id = api.get(URL).json()["battle_id"]
    Battle.objects.filter(pk=battle_id).update(status="finished")
    assert api.get(URL).json() == {"status": "idle"}


# --- already in a battle ----------------------------------------------------


def test_a_player_in_a_running_battle_cannot_queue(as_user, player, running_battle):
    a = player()
    battle = running_battle(a, minutes_ago=5, duration=30)
    response = as_user(a).post(URL, {"mode": "duel"}, format="json")
    assert response.status_code == 409
    assert response.json() == {"code": "already_in_battle", "battle_id": battle.pk}
    assert queue.size("duel") == 0


def test_a_stuck_active_battle_does_not_block(as_user, player, running_battle):
    a = player()
    running_battle(a, minutes_ago=30 + 5 + 1, duration=30)  # past duration + 5 min
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 200


def test_a_running_battle_just_inside_the_grace_still_blocks(as_user, player, running_battle):
    a = player()
    running_battle(a, minutes_ago=30 + 4, duration=30)
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 409


def test_a_spectator_of_a_running_battle_is_not_blocked(as_user, player, running_battle):
    a = player()
    battle = running_battle(player(), minutes_ago=1)
    Participant.objects.create(battle=battle, user=a, role="spectator", status="playing")
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 200


def test_pending_lobbies_block_only_when_they_are_fresh_and_ranked(as_user, player, running_battle):
    from datetime import timedelta  # noqa: PLC0415

    from django.utils import timezone  # noqa: PLC0415

    a = player()
    unranked = running_battle(a, status="pending", ranked=False)
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 200  # unranked lobby
    as_user(a).delete(URL)

    ranked = running_battle(a, status="pending", ranked=True)
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 409
    Battle.objects.filter(pk=ranked.pk).update(created_at=timezone.now() - timedelta(minutes=4))
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").status_code == 200
    assert unranked.pk != ranked.pk


# --- me ---------------------------------------------------------------------


def test_me_shows_the_queue_and_the_active_battle(as_user, player, running_battle):
    a = player(1500)
    api = as_user(a)
    body = api.get("/api/ratings/me/").json()
    assert body["queue"] == {"status": "idle", "mode": None} and body["active_battle_id"] is None

    api.post(URL, {"mode": "ffa"}, format="json")
    assert api.get("/api/ratings/me/").json()["queue"] == {"status": "searching", "mode": "ffa"}
    api.delete(URL)

    battle = running_battle(a, minutes_ago=2)
    assert api.get("/api/ratings/me/").json()["active_battle_id"] == battle.pk


def test_me_shows_idle_once_the_matched_battle_is_over(as_user, player, mm_redis):
    a, b = player(), player()
    for u in (a, b):
        as_user(u).post(URL, {"mode": "duel"}, format="json")
    api = as_user(a)
    battle_id = api.get(URL).json()["battle_id"]  # the poll runs the matchmaker
    assert api.get("/api/ratings/me/").json()["queue"]["status"] == "matched"
    Battle.objects.filter(pk=battle_id).update(status="finished")
    assert api.get("/api/ratings/me/").json()["queue"] == {"status": "idle", "mode": None}
    assert queue.get_match(a) is None  # the stale key is gone


# --- failures ---------------------------------------------------------------


def test_redis_down_is_503_for_the_queue_but_not_for_the_profile(as_user, player, monkeypatch):
    dead = redis.Redis.from_url("redis://127.0.0.1:1/0", decode_responses=True, socket_connect_timeout=1)
    monkeypatch.setattr(queue, "rds", dead)
    api = as_user(player())
    for call in (lambda: api.get(URL), lambda: api.post(URL, {"mode": "duel"}, format="json"), lambda: api.delete(URL)):
        response = call()
        assert response.status_code == 503, response.content
    me = api.get("/api/ratings/me/")
    assert me.status_code == 200 and me.json()["queue"]["status"] == "idle"


def test_a_failing_tick_does_not_break_the_poll(as_user, player, monkeypatch):
    a = player()
    api = as_user(a)
    api.post(URL, {"mode": "duel"}, format="json")
    monkeypatch.setattr(matchmaker, "tick", lambda: 1 / 0)
    assert api.get(URL).json()["status"] == "searching"


def test_the_queue_endpoints_are_throttled(as_user, player):
    api = as_user(player())
    for _ in range(10):
        assert api.post(URL, {"mode": "duel"}, format="json").status_code == 200
    assert api.post(URL, {"mode": "duel"}, format="json").status_code == 429
    for _ in range(90):
        assert api.get(URL).status_code == 200
    assert api.get(URL).status_code == 429


def test_who_missed_a_ranked_match_waits_before_the_next_search(as_user, player, internal):
    a, b = player(), player()
    for u in (a, b):
        as_user(u).post(URL, {"mode": "duel"}, format="json")
    battle_id = as_user(a).get(URL).json()["battle_id"]

    assert internal("delete", f"/internal/battles/delete/{battle_id}/?absent={b.pk}").status_code == 204

    refused = as_user(b).post(URL, {"mode": "duel"}, format="json")
    assert refused.status_code == 409 and refused.json()["code"] == "cooldown"
    assert 0 < refused.json()["retry_after"] <= 120
    assert as_user(a).post(URL, {"mode": "duel"}, format="json").json()["status"] == "searching"


def test_a_ranked_battle_names_its_task_only_when_it_runs(player, running_battle):
    battle = running_battle(player(), minutes_ago=1, duration=30)
    battle.ranked = True
    assert battle.visible_task == battle.task
    battle.status = Battle.Status.PENDING
    assert battle.visible_task is None
