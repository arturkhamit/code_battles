# ruff: noqa: S101, S106
"""Participant.left_at: set when a player leaves a running battle, cleared on return, and not
erased by finish_battle (which overwrites `status`)."""

import pytest
from django.db.models import ProtectedError

from apps.battles.models import Participant

pytestmark = pytest.mark.django_db


def join(internal, battle, user):
    return internal("patch", f"/internal/battles/join/{battle.id}/", {"user_id": user.id})


def leave(internal, battle, user):
    return internal("patch", f"/internal/battles/leave/{battle.id}/", {"user_id": user.id})


def start(internal, battle, user):
    return internal("patch", f"/internal/battles/start/{battle.id}/", {"user_id": user.id})


def left_at(battle, user):
    return Participant.objects.get(battle=battle, user=user).left_at


def test_leaving_a_running_battle_sets_left_at_and_a_rejoin_clears_it(internal, ranked):
    battle, a, b = ranked
    assert start(internal, battle, a).status_code == 200
    assert left_at(battle, a) is None

    assert leave(internal, battle, a).status_code == 200
    assert left_at(battle, a) is not None
    assert left_at(battle, b) is None

    assert join(internal, battle, a).status_code == 200
    assert left_at(battle, a) is None


def test_left_at_survives_the_finish(internal, ranked):
    battle, a, b = ranked
    start(internal, battle, a)
    leave(internal, battle, b)
    internal("patch", f"/internal/battles/finish/{battle.id}/", {"winner_id": a.id})
    assert left_at(battle, b) is not None
    assert Participant.objects.get(battle=battle, user=b).status == "finished"


def test_leaving_a_pending_battle_does_not_touch_left_at(internal, make_battle, make_user):
    a, b = make_user(), make_user()
    battle = make_battle(creator=a)
    join(internal, battle, a)
    join(internal, battle, b)
    leave(internal, battle, b)
    assert not Participant.objects.filter(battle=battle, user=b).exists()
    assert left_at(battle, a) is None


def test_leaving_a_pending_ranked_battle_keeps_the_seat_so_the_player_can_come_back(internal, ranked):
    battle, a, b = ranked
    assert leave(internal, battle, b).status_code == 200
    assert Participant.objects.filter(battle=battle, user=b, role="player").exists()
    assert join(internal, battle, b).status_code == 200


def test_an_account_with_battles_cannot_be_deleted_with_the_history_of_others(ranked):
    battle, _, _ = ranked
    with pytest.raises(ProtectedError):
        battle.creator.delete()
