"""Matchmaking constants. Each can be overridden by a setting of the same name (MM_*)."""

from django.conf import settings


def _get(name, default):
    return getattr(settings, f"MM_{name}", default)


# --- task choice
TASK_OFFSET = _get("TASK_OFFSET", 250)  # target difficulty = average rating - this
TASK_MIN = _get("TASK_MIN", 800)
TASK_MAX = _get("TASK_MAX", 2400)
TASK_WINDOW = _get("TASK_WINDOW", 150)  # first try: target +- this, then TASK_WINDOW_WIDE
TASK_WINDOW_WIDE = _get("TASK_WINDOW_WIDE", 300)
TASK_MAX_TIME_LIMIT_MS = _get("TASK_MAX_TIME_LIMIT_MS", 10_000)
TASK_MAX_MEMORY_BYTES = _get("TASK_MAX_MEMORY_BYTES", 1024**3)

# --- battle
RANKED_DURATION_MIN = _get("RANKED_DURATION_MIN", 30)  # minutes, both modes

# --- queue
MODES = ("duel", "ffa")
TICKET_TTL = _get("TICKET_TTL", 20)  # seconds; every poll renews it, so a closed tab drops out
SEARCH_TIMEOUT = _get("SEARCH_TIMEOUT", 120)  # seconds of searching, then status "timeout"
MATCH_TTL = _get("MATCH_TTL", 300)  # a page reload finds the match for this long
TICK_LOCK_MS = _get("TICK_LOCK_MS", 1000)  # at most one tick per second in the whole cluster
HOUSEKEEPING_EVERY_S = _get("HOUSEKEEPING_EVERY_S", 30)
PAIR_TTL = _get("PAIR_TTL", 24 * 3600)

# --- rating window: 100, 150, 200 ... every 5 s of waiting; unlimited after WINDOW_OPEN_AFTER
WINDOW_BASE = _get("WINDOW_BASE", 100)
WINDOW_STEP = _get("WINDOW_STEP", 50)
WINDOW_STEP_EVERY_S = _get("WINDOW_STEP_EVERY_S", 5)
WINDOW_MAX = _get("WINDOW_MAX", 600)
WINDOW_OPEN_AFTER = _get("WINDOW_OPEN_AFTER", 45)

NO_SHOW_COOLDOWN_S = _get("NO_SHOW_COOLDOWN_S", 120)  # who missed a found match waits before the next search

# --- forming matches
FFA_MIN = 3
FFA_MAX = 4
FFA_FILL_WAIT = _get("FFA_FILL_WAIT", 20)  # seconds the oldest ticket waits for a 4th player
PAIR_LIMIT = _get("PAIR_LIMIT", 3)  # the same two players never meet more than this often per day
REPEAT_AVOID_WAIT = _get("REPEAT_AVOID_WAIT", 30)  # ... and avoid a recent rival while waiting less

# --- "already in a battle"
STALE_ACTIVE_GRACE_MIN = _get("STALE_ACTIVE_GRACE_MIN", 5)  # active past duration + this: stuck
PENDING_RANKED_MAX_AGE_S = _get("PENDING_RANKED_MAX_AGE_S", 180)  # nobody came: housekeeping deletes it
