"""Read side of the rating: the queries and the shapes the API answers with."""

from django.db.models import Count, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce

from apps.accounts.models import Profile
from apps.ratings import config, leagues


def qualified():
    """Profiles that are on the leaderboard."""
    return Profile.objects.filter(ranked_games__gte=config.LEADERBOARD_MIN_GAMES)


def rank_of(rating: int) -> int:
    return 1 + qualified().filter(rating__gt=rating).count()


def rank_annotation():
    """1 + the number of leaderboard players with a higher rating. A subquery rather than a
    window function: filters (q, league) must not change a player's place."""
    better = (
        qualified()
        .filter(rating__gt=OuterRef("rating"))
        .order_by()
        .annotate(one=Value(1))
        .values("one")
        .annotate(n=Count("pk"))
        .values("n")
    )
    return 1 + Coalesce(Subquery(better), 0)


def stats(username: str, profile: Profile | None, rank: int | None) -> dict:
    """PlayerStats of the API. A user without a profile row is a newcomer."""
    rating = (profile.rating if profile else None) or config.START
    games = profile.ranked_games if profile else 0
    wins = profile.ranked_wins if profile else 0
    return {
        "username": username,
        "rating": rating,
        "league": leagues.league(rating),
        "rank": rank,
        "games": games,
        "wins": wins,
        "draws": profile.ranked_draws if profile else 0,
        "losses": profile.ranked_losses if profile else 0,
        "win_rate": round(wins / games, 3) if games else 0.0,  # a fraction, 0..1
        "peak_rating": profile.peak_rating if profile else config.START,
        "provisional": games < config.PROVISIONAL_GAMES,
    }


def own_rank(profile: Profile | None) -> int | None:
    """None until the player has enough games for the leaderboard."""
    if profile is None or profile.ranked_games < config.LEADERBOARD_MIN_GAMES:
        return None
    return rank_of(profile.rating or config.START)
