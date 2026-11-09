from apps.battles.throttles import _FailOpenThrottle


class LeaderboardThrottle(_FailOpenThrottle):
    """Public: counted per user, or per IP for anonymous callers."""

    scope = "leaderboard"


class RatingsReadThrottle(_FailOpenThrottle):
    scope = "ratings_read"
