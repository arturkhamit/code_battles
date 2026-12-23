"""Rating constants. Each can be overridden by a setting of the same name (RATING_*)."""

from django.conf import settings


def _get(name, default):
    return getattr(settings, f"RATING_{name}", default)


START = _get("START", 1200)
FLOOR = _get("FLOOR", 100)
PROVISIONAL_GAMES = _get("PROVISIONAL_GAMES", 10)  # K=40 for this many first ranked games
DRAW_SCALE = _get("DRAW_SCALE", 0.5)  # a draw moves the rating half as much
# out of the battle for less than this when it ended: a dropped connection, not a leaver. Not more
# than RANKED_FORFEIT_SECONDS of FastAPI, or a forfeit would count as staying
LEAVE_GRACE_S = _get("LEAVE_GRACE_S", 60)
LEADERBOARD_MIN_GAMES = _get("LEADERBOARD_MIN_GAMES", 3)
# the n-th ranked duel of one pair within ANTI_FARM_HOURS counts with this factor (n counted before)
ANTI_FARM_HOURS = _get("ANTI_FARM_HOURS", 24)
ANTI_FARM_SCALE = {0: 1.0, 1: 1.0, 2: 0.5, 3: 0.25}
