# ruff: noqa: S101, S106
"""rate_pending_battles and void_rating: repair tools, idempotent."""

from io import StringIO

import pytest
from django.core.management import CommandError, call_command
from django.utils import timezone

from apps.accounts.models import Profile
from apps.battles.models import Battle, Participant
from apps.battles.services.finish_battle import finish_battle
from apps.ratings import services
from apps.ratings.models import RatingChange

pytestmark = pytest.mark.django_db


@pytest.fixture
def duel(make_battle, make_user):
    def make(a=None, b=None):
        a, b = a or make_user(), b or make_user()
        battle = make_battle(creator=a, ranked=True, status="active", start_time=timezone.now())
        for u in (a, b):
            Participant.objects.create(battle=battle, user=u, status="playing")
        return battle, a, b

    return make


def run(name, *args):
    out = StringIO()
    call_command(name, *args, stdout=out, stderr=StringIO())
    return out.getvalue()


def unrated_finish(battle, winner, monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(services, "apply_battle_result", lambda b: 1 / 0)
        finish_battle(battle_id=battle.id, winner_id=winner.id)


def test_rate_pending_battles_rates_each_battle_once_oldest_first(duel, monkeypatch):
    first, a, b = duel()
    unrated_finish(first, a, monkeypatch)
    second, _, _ = duel(a, b)
    unrated_finish(second, b, monkeypatch)
    assert RatingChange.objects.count() == 0

    assert "Rated 2 battle(s), 0 failed" in run("rate_pending_battles")
    assert "Rated 0 battle(s)" in run("rate_pending_battles")  # a repeat finds nothing

    assert RatingChange.objects.count() == 4
    chain = RatingChange.objects.filter(user=a).order_by("created_at", "id")
    first_row, second_row = chain
    assert (first_row.battle_id, second_row.battle_id) == (first.id, second.id)
    assert second_row.rating_before == first_row.rating_after
    assert Profile.objects.get(user=a).ranked_games == 2


def test_rate_pending_battles_leaves_unranked_and_running_battles_alone(duel, make_battle):
    unranked = make_battle(status="finished", ranked=False)
    running, _, _ = duel()
    run("rate_pending_battles")
    assert Battle.objects.filter(pk__in=[unranked.pk, running.pk], rated_at__isnull=False).count() == 0


def test_void_rating_restores_ratings_and_stats_and_is_not_rated_again(duel):
    first, a, b = duel()
    finish_battle(battle_id=first.id, winner_id=a.id)
    second, _, _ = duel(a, b)
    finish_battle(battle_id=second.id, winner_id=a.id)
    assert Profile.objects.get(user=a).ranked_games == 2

    assert "2 player(s) restored" in run("void_rating", str(second.id))

    pa, pb = Profile.objects.get(user=a), Profile.objects.get(user=b)
    row = RatingChange.objects.get(battle=first, user=a)
    assert (pa.rating, pa.ranked_games, pa.ranked_wins, pa.peak_rating) == (row.rating_after, 1, 1, row.rating_after)
    assert (pb.ranked_games, pb.ranked_losses) == (1, 1)
    assert RatingChange.objects.filter(battle=second).count() == 0
    assert Battle.objects.get(pk=second.pk).rated_at is not None

    assert "0 player(s) restored" in run("void_rating", str(second.id))  # idempotent
    run("rate_pending_battles")
    assert RatingChange.objects.filter(battle=second).count() == 0  # not rated again
    assert Profile.objects.get(user=a).ranked_games == 1


def test_void_rating_of_an_unknown_battle_is_an_error():
    with pytest.raises(CommandError):
        run("void_rating", "999999")
