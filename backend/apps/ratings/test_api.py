# ruff: noqa: S101, S106
"""The read API of the rating: /api/ratings/*. Needs Postgres and Redis (see pytest.ini)."""

import pytest
from django.utils import timezone

from apps.accounts.models import Profile
from apps.battles.models import Participant
from apps.battles.services.finish_battle import finish_battle

pytestmark = pytest.mark.django_db

LB = "/api/ratings/leaderboard/"


@pytest.fixture
def table(make_user):
    """Profiles with (name, rating, games): returns {name: user}."""

    def make(*rows):
        users = {}
        for name, rating, games in rows:
            u = make_user()
            u.username = name
            u.save()
            Profile.objects.create(
                user=u, rating=rating, ranked_games=games, ranked_wins=games, peak_rating=rating
            )
            users[name] = u
        return users

    return make


def names(response):
    return [r["username"] for r in response.json()["results"]]


# --- leaderboard ------------------------------------------------------------


def test_the_leaderboard_is_public_and_lists_only_players_with_enough_games(api, table):
    table(("ann", 1500, 5), ("bob", 1700, 3), ("newbie", 2500, 2), ("zero", 1200, 0))

    response = api.get(LB)

    assert response.status_code == 200
    body = response.json()
    assert (body["count"], body["me"]) == (2, None)
    assert names(response) == ["bob", "ann"]
    assert body["results"][0] == {
        "username": "bob", "rating": 1700, "league": {"key": "platinum", "label": "Platinum"},
        "rank": 1, "games": 3, "wins": 3, "draws": 0, "losses": 0, "win_rate": 1.0,
        "peak_rating": 1700, "provisional": True,
    }  # fmt: skip
    assert "email" not in str(body) and "id" not in body["results"][0]


def test_equal_ratings_share_a_rank_and_the_next_rank_skips(api, table):
    table(("a", 1500, 4), ("b", 1500, 4), ("c", 1400, 4), ("d", 1300, 4))
    ranks = {r["username"]: r["rank"] for r in api.get(LB).json()["results"]}
    assert ranks == {"a": 1, "b": 1, "c": 3, "d": 4}
    assert names(api.get(LB)) == ["a", "b", "c", "d"]  # ties by id


def test_pagination_and_the_rank_survives_a_filter(api, table):
    table(*[(f"p{i:02d}", 1000 + 10 * i, 5) for i in range(30)])

    page = api.get(LB, {"limit": 10, "offset": 10}).json()
    assert (page["count"], len(page["results"]), page["results"][0]["rank"]) == (30, 10, 11)
    assert page["next"] and page["previous"]

    found = api.get(LB, {"q": "P05"}).json()["results"]  # case-insensitive part of a name
    assert [(r["username"], r["rank"]) for r in found] == [("p05", 25)]
    assert api.get(LB, {"limit": 500}).json()["results"].__len__() == 30  # max_limit 50 > 30


def test_league_filter(api, table):
    table(("bronze", 1000, 5), ("silver", 1100, 5), ("silver2", 1399, 5), ("gold", 1400, 5))
    assert names(api.get(LB, {"league": "silver"})) == ["silver2", "silver"]
    assert names(api.get(LB, {"league": "bronze"})) == ["bronze"]
    assert names(api.get(LB, {"league": "gold"})) == ["gold"]
    assert api.get(LB, {"league": "legend"}).status_code == 400


def test_me_in_the_leaderboard(api, table):
    users = table(("ann", 1500, 5), ("bob", 1400, 5), ("rookie", 1300, 1))
    api.force_authenticate(users["bob"])
    assert api.get(LB).json()["me"] == {"rank": 2, "rating": 1400, "games": 5}
    api.force_authenticate(users["rookie"])
    assert api.get(LB).json()["me"] == {"rank": None, "rating": 1300, "games": 1}


def test_a_stale_token_does_not_break_public_pages(api, table):
    table(("ann", 1500, 5))
    response = api.get(LB, HTTP_AUTHORIZATION="Bearer not-a-token")
    assert response.status_code == 200 and response.json()["me"] is None


# --- player pages -----------------------------------------------------------


def test_player_profile(api, table):
    users = table(("ann", 1500, 5))
    Profile.objects.filter(user=users["ann"]).update(avatar="http://a/b.png", ranked_wins=3, ranked_losses=2)

    response = api.get("/api/ratings/players/ann/")

    assert response.status_code == 200
    body = response.json()
    assert body["username"] == "ann" and body["avatar"] == "http://a/b.png"
    assert (body["rating"], body["rank"], body["games"], body["wins"], body["losses"]) == (1500, 1, 5, 3, 2)
    assert body["win_rate"] == 0.6 and body["provisional"] is True
    assert body["league"]["key"] == "gold"
    assert body["next_league"] == {"key": "platinum", "label": "Platinum", "at": 1700}
    assert body["recent_form"] == []
    assert body["member_since"]
    assert set(body) == {
        "username", "avatar", "member_since", "rating", "league", "next_league", "rank", "games",
        "wins", "draws", "losses", "win_rate", "peak_rating", "provisional", "recent_form",
    }  # fmt: skip


def test_an_unknown_player_is_404_and_a_player_without_a_profile_is_a_newcomer(api, make_user):
    assert api.get("/api/ratings/players/nobody/").status_code == 404
    assert api.get("/api/ratings/players/nobody/history/").status_code == 404
    assert api.get("/api/ratings/players/nobody/matches/").status_code == 404
    u = make_user()
    body = api.get(f"/api/ratings/players/{u.username}/").json()
    assert (body["rating"], body["games"], body["rank"], body["league"]["key"]) == (1200, 0, None, "silver")


def test_me_needs_a_login(api, table):
    assert api.get("/api/ratings/me/").status_code == 401
    users = table(("ann", 1500, 5))
    api.force_authenticate(users["ann"])
    body = api.get("/api/ratings/me/").json()
    assert body["username"] == "ann" and body["rating"] == 1500
    # the Ranked page draws the league progress from /me: without it every player read "Top league reached."
    assert body["next_league"] == {"key": "platinum", "label": "Platinum", "at": 1700}


# --- history, matches, result -----------------------------------------------


@pytest.fixture
def played(running):
    """ann beat bob (ranked), then lost to bob (ranked), then a draw."""
    out = []
    battle, (ann, bob) = running(ratings=[1200, 1200])
    finish_battle(battle_id=battle.id, winner_id=ann.id)
    out.append(battle)
    for winner in (bob, None):
        nxt, _ = running(n=2)
        Participant.objects.filter(battle=nxt).delete()
        for u in (ann, bob):
            Participant.objects.create(battle=nxt, user=u, status="playing")
        finish_battle(battle_id=nxt.id, winner_id=winner.id if winner else None)
        out.append(nxt)
    return out, ann, bob


def test_history_is_oldest_first_with_a_start_point(api, played):
    battles, ann, _ = played

    points = api.get(f"/api/ratings/players/{ann.username}/history/").json()["points"]

    assert [p["battle_id"] for p in points] == [None, *[b.id for b in battles]]
    assert points[0]["rating"] == 1200 and points[0]["delta"] == 0
    assert points[1]["rating"] == 1220 and points[1]["delta"] == 20
    assert all(p["at"] for p in points)
    last2 = api.get(f"/api/ratings/players/{ann.username}/history/", {"limit": 2}).json()["points"]
    assert [p["battle_id"] for p in last2] == [None, battles[1].id, battles[2].id]
    assert last2[0]["rating"] == points[1]["rating"]  # the start is the rating before the first listed
    assert api.get(f"/api/ratings/players/{ann.username}/history/", {"limit": "x"}).status_code == 400


def test_history_of_a_player_without_games_is_empty(api, make_user):
    u = make_user()
    assert api.get(f"/api/ratings/players/{u.username}/history/").json() == {"points": []}


def test_recent_form_is_newest_first(api, played):
    _, ann, bob = played
    assert api.get(f"/api/ratings/players/{ann.username}/").json()["recent_form"] == ["D", "L", "W"]
    assert api.get(f"/api/ratings/players/{bob.username}/").json()["recent_form"] == ["D", "W", "L"]


def test_matches_page_and_filters(api, played):
    battles, ann, bob = played
    url = f"/api/ratings/players/{ann.username}/matches/"

    body = api.get(url).json()

    assert body["count"] == 3
    first = body["results"][0]
    assert first["battle_id"] == battles[2].id  # newest first
    assert set(first) == {
        "battle_id", "finished_at", "type", "ranked", "task", "result", "place", "players_count",
        "opponents", "rating_delta", "rating_after",
    }  # fmt: skip
    assert first["opponents"] == [{"username": bob.username}]
    assert first["task"]["id"] == 1 and first["players_count"] == 2
    assert [r["result"] for r in body["results"]] == ["draw", "loss", "win"]
    assert [r["place"] for r in body["results"]] == [1, 2, 1]
    assert body["results"][2]["rating_delta"] == 20 and body["results"][2]["rating_after"] == 1220
    assert [r["battle_id"] for r in api.get(url, {"result": "loss"}).json()["results"]] == [battles[1].id]
    assert api.get(url, {"ranked": "false"}).json()["count"] == 0
    assert api.get(url, {"ranked": "true"}).json()["count"] == 3
    assert api.get(url, {"result": "won"}).status_code == 400
    assert api.get(url, {"ranked": "maybe"}).status_code == 400
    assert api.get(url, {"limit": 1, "offset": 1}).json()["results"][0]["battle_id"] == battles[1].id


def test_matches_include_unranked_battles_and_leavers(api, running):
    battle, (ann, bob) = running(ranked=False)
    Participant.objects.filter(battle=battle, user=bob).update(left_at=timezone.now())
    finish_battle(battle_id=battle.id, winner_id=None)

    row = api.get(f"/api/ratings/players/{bob.username}/matches/").json()["results"][0]
    assert (row["result"], row["ranked"], row["rating_delta"], row["rating_after"]) == ("left", False, None, None)
    ann_row = api.get(f"/api/ratings/players/{ann.username}/matches/").json()["results"][0]
    assert ann_row["result"] == "draw"
    assert api.get(f"/api/ratings/players/{bob.username}/matches/", {"result": "left"}).json()["count"] == 1


def test_matches_run_a_fixed_number_of_queries(api, played, django_assert_num_queries):
    _, ann, _ = played
    # user, count, page, tasks, opponents
    with django_assert_num_queries(5):
        assert api.get(f"/api/ratings/players/{ann.username}/matches/").status_code == 200


def test_battle_result_for_participants_only(api, running, make_user):
    battle, (ann, bob) = running(ratings=[1200, 1200])
    url = f"/api/ratings/battles/{battle.id}/result/"
    api.force_authenticate(ann)
    before = api.get(url).json()
    assert before["rated"] is False and before["status"] == "active" and before["reason"] is None
    assert before["players"][0]["place"] is None

    finish_battle(battle_id=battle.id, winner_id=ann.id)
    body = api.get(url).json()

    assert body == {
        "battle_id": battle.id, "task_id": battle.task, "ranked": True, "type": "1v1",
        "status": "finished",
        "reason": "solved", "winner": {"username": ann.username}, "rated": True,
        "players": [
            {"username": ann.username, "place": 1, "outcome": "win", "rating_before": 1200,
             "rating_after": 1220, "delta": 20, "provisional": True},
            {"username": bob.username, "place": 2, "outcome": "loss", "rating_before": 1200,
             "rating_after": 1180, "delta": -20, "provisional": True},
        ],
    }  # fmt: skip

    api.force_authenticate(make_user())
    assert api.get(url).status_code == 403
    assert api.get("/api/ratings/battles/99999/result/").status_code == 404
    api.force_authenticate(None)
    assert api.get(url).status_code == 401


def test_battle_result_before_the_rating_is_applied(api, running, monkeypatch):
    from apps.ratings import services  # noqa: PLC0415

    battle, (ann, bob) = running()
    monkeypatch.setattr(services, "apply_battle_result", lambda b: 1 / 0)
    finish_battle(battle_id=battle.id, winner_id=None)
    api.force_authenticate(ann)

    body = api.get(f"/api/ratings/battles/{battle.id}/result/").json()

    assert (body["rated"], body["reason"], body["winner"]) == (False, "time_up", None)
    assert {p["outcome"] for p in body["players"]} == {"draw"}
    assert body["players"][0]["rating_after"] is None


def test_the_public_pages_are_throttled(api, settings):
    for _ in range(60):
        assert api.get(LB).status_code == 200
    assert api.get(LB).status_code == 429
