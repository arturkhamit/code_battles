# ruff: noqa: S101, S106
"""GET /internal/battles/<id>/state/ and the `ranked` flag FastAPI reads on join and in the list."""

import pytest

from apps.battles.models import Participant

pytestmark = pytest.mark.django_db


def state(internal, battle_id):
    return internal("get", f"/internal/battles/{battle_id}/state/")


def test_state_of_a_ranked_battle(internal, ranked):
    battle, a, b = ranked

    response = state(internal, battle.id)

    assert response.status_code == 200
    assert response.json() == {
        "ranked": True, "status": "pending", "creator_id": a.id, "max_participants": 2,
        "players": [
            {"user_id": a.id, "username": a.username, "status": "waiting", "left_at": None},
            {"user_id": b.id, "username": b.username, "status": "waiting", "left_at": None},
        ],
    }  # fmt: skip


def test_state_shows_who_left_a_running_battle(internal, ranked):
    battle, a, b = ranked
    internal("patch", f"/internal/battles/start/{battle.id}/", {"user_id": a.id})
    internal("patch", f"/internal/battles/leave/{battle.id}/", {"user_id": b.id})

    body = state(internal, battle.id).json()

    assert body["status"] == "active"
    left = {p["user_id"]: p for p in body["players"]}
    assert left[a.id]["left_at"] is None and left[a.id]["status"] == "playing"
    assert left[b.id]["left_at"] is not None and left[b.id]["status"] == "disconnected"


def test_state_lists_players_only(internal, ranked, make_user):
    battle, a, b = ranked
    Participant.objects.create(battle=battle, user=make_user(), role="spectator")
    assert [p["user_id"] for p in state(internal, battle.id).json()["players"]] == [a.id, b.id]


def test_state_of_an_unknown_battle_is_404_and_needs_the_internal_token(api, internal, ranked):
    assert state(internal, 999999).status_code == 404
    battle, _, _ = ranked
    assert api.get(f"/internal/battles/{battle.id}/state/").status_code == 403


def test_join_and_the_list_tell_whether_the_battle_is_ranked(internal, ranked, make_battle, make_user):
    battle, a, _ = ranked
    joined = internal("patch", f"/internal/battles/join/{battle.id}/", {"user_id": a.id}).json()
    assert joined["ranked"] is True
    plain = make_battle()
    assert internal("patch", f"/internal/battles/join/{plain.id}/", {"user_id": make_user().id}).json()["ranked"] is False

    listed = {b["id"]: b for b in internal("get", "/internal/battles/").json()}
    assert (listed[battle.id]["ranked"], listed[plain.id]["ranked"]) == (True, False)
