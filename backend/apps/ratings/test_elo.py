# ruff: noqa: S101
"""The Elo core and the leagues: pure functions, no database."""

import pytest

from apps.ratings import config, elo, leagues


def p(uid, rating=1200, games=0, rank=1):
    return {"user_id": uid, "rating": rating, "games": games, "rank": rank}


def test_equal_newcomers_move_by_20():
    out = elo.compute([p(1, rank=1), p(2, rank=2)])
    assert out == {1: pytest.approx(20), 2: pytest.approx(-20)}


def test_the_favourite_gains_little_and_the_underdog_gains_a_lot():
    favourite_wins = elo.compute([p(1, 1400, rank=1), p(2, 1000, rank=2)])
    underdog_wins = elo.compute([p(1, 1400, rank=2), p(2, 1000, rank=1)])
    assert favourite_wins[1] == pytest.approx(40 * (1 - 0.9091), abs=0.01)  # E = 0.9091
    assert underdog_wins[2] == pytest.approx(40 * (1 - 0.0909), abs=0.01)
    assert underdog_wins[2] > 3 * favourite_wins[1]


def test_k_factor_by_games_and_rating():
    assert elo.k_factor(0, 1200) == 40
    assert elo.k_factor(config.PROVISIONAL_GAMES - 1, 2500) == 40
    assert elo.k_factor(config.PROVISIONAL_GAMES, 1999) == 24
    assert elo.k_factor(config.PROVISIONAL_GAMES, 2000) == 16


def test_a_draw_between_equals_changes_nothing_and_between_unequals_favours_the_weaker():
    equal = elo.compute([p(1, rank=1), p(2, rank=1)])
    assert equal == {1: pytest.approx(0), 2: pytest.approx(0)}
    unequal = elo.compute([p(1, 1400, rank=1), p(2, 1000, rank=1)])
    assert unequal[1] < 0 < unequal[2]


@pytest.mark.parametrize("n", [2, 3, 4])
def test_the_deltas_of_equal_ffa_players_sum_to_zero_and_stay_within_k(n):
    ratings = [1000, 1250, 1500, 1800][:n]
    players = [p(i, ratings[i], games=20, rank=i + 1) for i in range(n)]
    out = elo.compute(players)
    assert sum(out.values()) == pytest.approx(0, abs=1e-9)
    assert all(abs(d) <= 24 for d in out.values())
    assert out[0] > 0 > out[n - 1] or n == 2  # first gains, last loses


def test_ffa_equal_ratings_winner_and_losers():
    out = elo.compute([p(1, rank=1), p(2, rank=2), p(3, rank=2), p(4, rank=2)])
    assert out[1] == pytest.approx(40 * (1 - 0.5))  # wins all three pairs: K * 0.5
    assert out[2] == out[3] == out[4]
    assert sum(out.values()) == pytest.approx(0)


def test_ties_inside_a_group_score_half():
    out = elo.compute([p(1, rank=1), p(2, rank=2), p(3, rank=2)])
    assert out == {1: pytest.approx(20), 2: pytest.approx(-10), 3: pytest.approx(-10)}


def test_rounding_scale_and_floor():
    assert elo.round_half_up(0.5) == 1
    assert elo.round_half_up(-0.5) == 0
    assert elo.round_half_up(-0.51) == -1
    assert elo.new_rating(1200, 20) == 1220
    assert elo.new_rating(1200, 19.0, scale=0.5) == 1210  # 9.5 rounds up
    assert elo.new_rating(110, -40) == config.FLOOR  # never below the floor
    assert elo.new_rating(config.FLOOR, -40) == config.FLOOR


@pytest.mark.parametrize(
    ("rating", "key"),
    [(0, "bronze"), (1099, "bronze"), (1100, "silver"), (1200, "silver"), (1399, "silver"),
     (1400, "gold"), (1699, "gold"), (1700, "platinum"), (1999, "platinum"),
     (2000, "diamond"), (2299, "diamond"), (2300, "master"), (3500, "master")],
)  # fmt: skip
def test_league_boundaries(rating, key):
    assert leagues.league(rating)["key"] == key


def test_next_league():
    assert leagues.next_league(1200) == {"key": "gold", "label": "Gold", "at": 1400}
    assert leagues.next_league(300) == {"key": "silver", "label": "Silver", "at": 1100}
    assert leagues.next_league(2300) is None


def test_league_range_matches_league():
    for key in ("bronze", "silver", "gold", "platinum", "diamond", "master"):
        low, high = leagues.league_range(key)
        for r in [x for x in (low, None if high is None else high - 1) if x is not None]:
            assert leagues.league(r)["key"] == key
