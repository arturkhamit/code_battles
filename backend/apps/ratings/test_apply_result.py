# ruff: noqa: S101, S106
"""apply_battle_result through finish_battle: places, Elo, statistics, idempotency, failures,
concurrency. Needs Postgres and Redis (see pytest.ini)."""

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import connections
from django.utils import timezone

from apps.accounts.models import Profile
from apps.battles.models import Battle, Participant
from apps.battles.services.finish_battle import finish_battle
from apps.ratings import services
from apps.ratings.models import RatingChange

pytestmark = pytest.mark.django_db


@pytest.fixture
def running(make_battle, make_user):
    """running(n=2, ranked=True, ratings=None) -> (battle, [users]): an active battle whose players
    are playing. ratings: start rating per player (profiles are made only when given)."""

    def make(n=2, ranked=True, ratings=None, games=0, kind=None, creator=None):
        users = [make_user() for _ in range(n)]
        if ratings:
            for u, r in zip(users, ratings, strict=True):
                Profile.objects.create(user=u, rating=r, ranked_games=games)
        battle = make_battle(
            creator=creator or users[0],
            ranked=ranked,
            type=kind or ("1v1" if n == 2 else "group"),
            max_participants=n,
            status="active",
            start_time=timezone.now(),
        )
        for u in users:
            Participant.objects.create(battle=battle, user=u, status="playing")
        return battle, users

    return make


def finish(internal, battle, winner):
    body = {"winner_id": winner.id if winner else None}
    return internal("patch", f"/internal/battles/finish/{battle.id}/", body)


def changes(battle):
    return {c.user_id: c for c in battle.rating_changes.all()}


def profile(user):
    return Profile.objects.get(user=user)


def leave_now(battle, user):
    Participant.objects.filter(battle=battle, user=user).update(
        status="disconnected", left_at=timezone.now()
    )


# --- places -----------------------------------------------------------------


def test_places_winner_stayers_leavers():
    places = services.compute_places(1, [(1, False), (2, False), (3, True), (4, False)])
    assert places == {1: (1, "win"), 2: (2, "loss"), 4: (2, "loss"), 3: (3, "left")}


def test_places_the_winner_who_left_is_still_first():
    assert services.compute_places(1, [(1, True), (2, False)]) == {1: (1, "win"), 2: (2, "loss")}


def test_places_without_a_winner_the_ones_who_stayed_draw_and_leavers_are_below():
    places = services.compute_places(None, [(1, False), (2, False), (3, True)])
    assert places == {1: (1, "draw"), 2: (1, "draw"), 3: (2, "left")}


def test_places_a_lone_stayer_beats_the_leaver_even_without_a_winner():
    assert services.compute_places(None, [(1, False), (2, True)]) == {1: (1, "win"), 2: (2, "left")}


def test_places_everybody_left_is_a_draw():
    assert services.compute_places(None, [(1, True), (2, True)]) == {1: (1, "draw"), 2: (1, "draw")}


def test_places_when_all_but_the_winner_left():
    assert services.compute_places(1, [(1, False), (2, True), (3, True)]) == {
        1: (1, "win"), 2: (2, "left"), 3: (2, "left"),
    }  # fmt: skip


# --- apply ------------------------------------------------------------------


def test_a_duel_win_moves_both_ratings_and_the_statistics(internal, running, published):
    battle, (a, b) = running()  # no profiles yet: they are made with the defaults

    assert finish(internal, battle, a).status_code == 200

    rows = changes(battle)
    assert (rows[a.id].delta, rows[b.id].delta) == (20, -20)
    assert (rows[a.id].place, rows[a.id].outcome) == (1, "win")
    assert (rows[b.id].place, rows[b.id].outcome) == (2, "loss")
    assert (rows[a.id].rating_before, rows[a.id].rating_after, rows[a.id].k_factor) == (1200, 1220, 40)
    assert rows[a.id].games_before == 0 and rows[a.id].scale == 1.0
    pa, pb = profile(a), profile(b)
    assert (pa.rating, pa.peak_rating, pa.ranked_games, pa.ranked_wins) == (1220, 1220, 1, 1)
    assert (pb.rating, pb.peak_rating, pb.ranked_games, pb.ranked_losses) == (1180, 1200, 1, 1)
    battle.refresh_from_db()
    assert battle.rated_at is not None and battle.status == "finished"

    events = [e for _, e in published if e["event"] == "rating_changes"]
    assert len(events) == 1
    data = events[0]["data"]
    assert (data["battle_id"], data["rated"]) == (battle.id, True)
    row = {p["user_id"]: p for p in data["players"]}[a.id]
    assert row == {
        "user_id": a.id, "username": a.username, "place": 1, "outcome": "win",
        "rating_before": 1200, "rating_after": 1220, "delta": 20,
    }  # fmt: skip


def test_time_up_between_equals_is_a_draw_with_no_change_and_counts_as_a_draw(internal, running):
    battle, (a, b) = running(ratings=[1200, 1200])

    finish(internal, battle, None)

    assert [c.delta for c in changes(battle).values()] == [0, 0]
    assert all(c.outcome == "draw" and c.scale == 0.5 for c in changes(battle).values())
    assert (profile(a).ranked_draws, profile(b).ranked_draws) == (1, 1)
    assert profile(a).ranked_games == 1


def test_a_draw_between_unequals_is_halved(internal, running):
    battle, (a, b) = running(ratings=[1400, 1000], games=20)  # K=24, E(a)=0.9091

    finish(internal, battle, None)

    rows = changes(battle)
    assert rows[a.id].delta == round(24 * (0.5 - 0.9091) * 0.5) == -5  # -4.9 rounds to -5
    assert rows[b.id].delta == 5


def test_a_player_who_left_loses_even_when_the_battle_ends_in_a_draw(internal, running):
    battle, (a, b) = running()
    leave_now(battle, b)

    finish(internal, battle, None)

    rows = changes(battle)
    assert (rows[a.id].outcome, rows[a.id].place, rows[a.id].delta) == ("win", 1, 20)
    assert (rows[b.id].outcome, rows[b.id].place, rows[b.id].delta) == ("left", 2, -20)
    assert profile(b).ranked_losses == 1


def test_the_winner_whose_socket_closed_before_the_finish_is_still_first(internal, running):
    battle, (a, b) = running()
    leave_now(battle, a)  # his socket dropped right after the winning submission

    finish(internal, battle, a)

    rows = changes(battle)
    assert (rows[a.id].place, rows[a.id].outcome) == (1, "win")
    assert rows[b.id].place == 2


def test_ffa_places_and_the_sum_of_deltas(internal, running):
    battle, users = running(n=4, ratings=[1200] * 4, games=20)
    a, b, c, d = users
    leave_now(battle, d)

    finish(internal, battle, a)

    rows = changes(battle)
    assert [rows[u.id].place for u in users] == [1, 2, 2, 3]
    assert [rows[u.id].outcome for u in users] == ["win", "loss", "loss", "left"]
    assert rows[b.id].delta == rows[c.id].delta
    assert rows[a.id].delta > 0 > rows[d.id].delta
    assert rows[d.id].delta < rows[b.id].delta
    assert abs(sum(r.delta for r in rows.values())) <= 2  # rounding only


def test_the_rating_never_drops_below_the_floor(internal, running):
    battle, (a, b) = running(ratings=[110, 110])  # K=40: -20 would give 90
    finish(internal, battle, a)
    assert profile(b).rating == 100
    assert changes(battle)[b.id].delta == -10  # the real change is stored


def test_unranked_battles_do_not_touch_the_rating(internal, running):
    battle, (a, b) = running(ranked=False, ratings=[1200, 1200])
    finish(internal, battle, a)
    assert RatingChange.objects.count() == 0
    assert (profile(a).rating, profile(a).ranked_games) == (1200, 0)
    battle.refresh_from_db()
    assert battle.rated_at is None


def test_a_ranked_battle_that_never_started_is_void_but_marked(internal, make_battle, make_user):
    a, b = make_user(), make_user()
    battle = make_battle(creator=a, ranked=True)
    for u in (a, b):
        Participant.objects.create(battle=battle, user=u)

    assert finish(internal, battle, a).status_code == 200

    battle.refresh_from_db()
    assert battle.rated_at is not None
    assert RatingChange.objects.count() == 0
    assert not Profile.objects.exists()


def test_a_single_player_battle_is_void(internal, running):
    battle, (a, b) = running()
    Participant.objects.filter(battle=battle, user=b).update(role="spectator")
    finish(internal, battle, a)
    assert RatingChange.objects.count() == 0
    battle.refresh_from_db()
    assert battle.rated_at is not None


# --- idempotency and failures ----------------------------------------------


def test_a_repeated_finish_does_not_rate_twice(internal, running, published):
    battle, (a, b) = running()
    finish(internal, battle, a)
    finish(internal, battle, a)
    finish(internal, battle, a)

    assert RatingChange.objects.count() == 2
    assert (profile(a).rating, profile(a).ranked_games) == (1220, 1)
    assert sum(1 for _, e in published if e["event"] == "rating_changes") == 1


def test_a_failed_calculation_does_not_fail_the_finish_and_a_repeat_heals_it(
    internal, running, monkeypatch
):
    battle, (a, b) = running()
    with monkeypatch.context() as m:
        m.setattr(services, "apply_battle_result", lambda battle: 1 / 0)
        assert finish(internal, battle, a).status_code == 200

    battle.refresh_from_db()
    assert battle.status == "finished" and battle.rated_at is None
    assert RatingChange.objects.count() == 0

    assert finish(internal, battle, a).status_code == 200  # the outbox of FastAPI retries
    battle.refresh_from_db()
    assert battle.rated_at is not None
    assert [c.delta for c in RatingChange.objects.order_by("user_id")] == [20, -20]


def test_a_failure_halfway_leaves_no_partial_writes(internal, running, monkeypatch):
    battle, (a, b) = running(ratings=[1200, 1200])

    def boom(*args, **kwargs):
        raise RuntimeError("db hiccup")

    monkeypatch.setattr(Profile.objects, "bulk_update", boom)  # after RatingChange.bulk_create
    assert finish(internal, battle, a).status_code == 200

    assert RatingChange.objects.count() == 0  # the savepoint undid the rows
    assert (profile(a).rating, profile(a).ranked_games) == (1200, 0)
    battle.refresh_from_db()
    assert battle.status == "finished" and battle.rated_at is None


def test_a_draw_callback_after_a_win_is_still_a_conflict(internal, running):
    battle, (a, b) = running()
    finish(internal, battle, a)
    assert finish(internal, battle, None).status_code == 409
    assert RatingChange.objects.count() == 2


# --- anti-farm --------------------------------------------------------------


def test_the_same_pair_gets_less_and_less_for_repeated_duels(running, make_battle):
    a_battle, (a, b) = running(ratings=[1500, 1500], games=20)
    seen = []
    for i in range(5):
        if i:
            battle = make_battle(
                creator=a, ranked=True, status="active", start_time=timezone.now()
            )
            for u in (a, b):
                Participant.objects.create(battle=battle, user=u, status="playing")
        else:
            battle = a_battle
        finish_battle(battle_id=battle.id, winner_id=a.id)
        seen.append(RatingChange.objects.get(battle=battle, user=a))

    assert [c.scale for c in seen] == [1.0, 1.0, 0.5, 0.25, 0.0]
    assert seen[-1].delta == 0
    assert seen[0].delta == 12  # K=24, E=0.5
    assert seen[1].delta > seen[2].delta > seen[3].delta > 0


def test_another_opponent_is_not_counted_against_the_pair(running, make_battle, make_user):
    first, (a, b) = running()
    finish_battle(battle_id=first.id, winner_id=a.id)
    second = make_battle(creator=a, ranked=True, status="active", start_time=timezone.now())
    for u in (a, make_user()):
        Participant.objects.create(battle=second, user=u, status="playing")

    finish_battle(battle_id=second.id, winner_id=a.id)

    assert {c.scale for c in RatingChange.objects.filter(battle=second)} == {1.0}


# --- concurrency ------------------------------------------------------------


def race(fns):
    barrier = threading.Barrier(len(fns))

    def run(fn):
        try:
            barrier.wait(timeout=10)
            return fn()
        finally:
            connections.close_all()

    with ThreadPoolExecutor(len(fns)) as pool:
        return list(pool.map(run, fns))


@pytest.mark.django_db(transaction=True)
def test_two_battles_with_a_shared_player_finishing_together_both_count(
    running, make_battle, make_user
):
    first, (a, b) = running(ratings=[1200, 1200])
    c = make_user()
    second = make_battle(creator=a, ranked=True, status="active", start_time=timezone.now())
    for u in (a, c):
        Participant.objects.create(battle=second, user=u, status="playing")

    race(
        [
            lambda: finish_battle(battle_id=first.id, winner_id=a.id),
            lambda: finish_battle(battle_id=second.id, winner_id=a.id),
        ]
    )

    pa = profile(a)
    assert (pa.ranked_games, pa.ranked_wins) == (2, 2)
    one, two = sorted(RatingChange.objects.filter(user=a), key=lambda r: r.rating_before)
    assert one.rating_before == 1200  # the later one started where the earlier one stopped
    assert two.rating_before == one.rating_after
    assert pa.rating == two.rating_after == 1200 + one.delta + two.delta
    assert RatingChange.objects.count() == 4


@pytest.mark.django_db(transaction=True)
def test_a_duplicate_finish_callback_in_parallel_rates_once(running):
    battle, (a, b) = running(ratings=[1200, 1200])

    race([lambda: finish_battle(battle_id=battle.id, winner_id=a.id) for _ in range(4)])

    assert RatingChange.objects.filter(battle=battle).count() == 2
    assert (profile(a).rating, profile(b).rating) == (1220, 1180)
    assert Battle.objects.get(pk=battle.pk).rated_at is not None
