# ruff: noqa: S101, S106
"""Ranked battles: nobody makes them by hand, nobody walks in uninvited."""

import pytest
from rest_framework.test import APIClient

from apps.battles.models import Participant

pytestmark = pytest.mark.django_db


def join(internal, battle, user, **body):
    return internal("patch", f"/internal/battles/join/{battle.id}/", {"user_id": user.id, **body})


def test_ranked_battles_cannot_be_created_through_the_api(user, task):
    client = APIClient()
    client.force_authenticate(user)
    body = {"type": "1v1", "task": task.id, "duration": 15, "ranked": True}
    response = client.post("/api/battles/create/", body, format="json")
    assert response.status_code == 400
    assert "Ranked battles are created by matchmaking only" in str(response.json())


def test_a_stranger_cannot_join_a_ranked_battle_even_with_the_invite_code(internal, ranked, make_user):
    battle, _, _ = ranked
    stranger = make_user()
    for body in ({}, {"role": "player"}, {"role": "spectator"}, {"invite_code": battle.invite_code}):
        assert join(internal, battle, stranger, **body).status_code == 403
    assert not Participant.objects.filter(battle=battle, user=stranger).exists()


def test_the_seated_players_of_a_ranked_battle_join_as_before(internal, ranked):
    battle, a, b = ranked
    for u in (a, b):
        response = join(internal, battle, u)
        assert (response.status_code, response.json()["role"]) == (200, "player")


def test_the_invite_code_does_not_tell_the_task_of_a_ranked_battle(api, internal, ranked):
    battle, a, _ = ranked  # a is the creator
    joined = internal("patch", f"/internal/battles/join/{battle.id}/", {"user_id": a.id})
    assert joined.status_code == 200
    assert joined.json()["invite_code"] is None and joined.json()["task_id"] is None

    api.force_authenticate(a)
    assert api.get(f"/api/battles/invite/{battle.invite_code}/").status_code == 404
