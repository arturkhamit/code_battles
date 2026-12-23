"""Read side of the rating: the queries and the shapes the API answers with."""

from django.db.models import Count

from apps.accounts.models import Profile
from apps.ratings import config, leagues


def qualified():
    """Profiles that are on the leaderboard."""
    return Profile.objects.filter(ranked_games__gte=config.LEADERBOARD_MIN_GAMES)


def rank_of(rating: int) -> int:
    return 1 + qualified().filter(rating__gt=rating).count()


def ranks_of(ratings) -> dict[int, int]:
    """{rating: rank} for the rows of one page, in one grouped query: a subquery per row made
    deep pages take a minute. Counted over the whole table, so filters do not change a place."""
    totals = list(qualified().order_by().values_list("rating").annotate(n=Count("pk")))
    return {r: 1 + sum(n for rating, n in totals if (rating or 0) > r) for r in ratings}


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
