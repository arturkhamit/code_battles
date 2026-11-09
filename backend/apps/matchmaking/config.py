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
