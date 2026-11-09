"""Choose the task of a ranked battle from the average rating of its players."""

import logging
from statistics import mean

from django.db.models import Q

from apps.battles.models import Battle
from apps.matchmaking import config
from apps.tasks.models import Task

logger = logging.getLogger(__name__)


def playable() -> Q:
    """What the code runner can judge: plain stdin/stdout, public tests to start from, sane limits."""
    return (
        Q(public_tests_count__gte=1, input_file="", output_file="")
        & (Q(time_limit_ms__isnull=True) | Q(time_limit_ms__range=(1, config.TASK_MAX_TIME_LIMIT_MS)))
        & (
            Q(memory_limit_bytes__isnull=True)
            | Q(memory_limit_bytes__range=(0, config.TASK_MAX_MEMORY_BYTES))
        )
    )


def target_difficulty(ratings) -> int:
    return max(config.TASK_MIN, min(config.TASK_MAX, round(mean(ratings)) - config.TASK_OFFSET))


def label_for(target: int) -> str:
    return "easy" if target < 1200 else "medium" if target < 1900 else "hard"


def pick_task(user_ids, ratings) -> int | None:
    """Id of a task (only the id: tests weigh megabytes), None only if the catalog has no task at all.

    Wider and wider: target +-150, +-300, the difficulty label, any playable task. A task one of
    the players already played in a ranked battle is skipped while there is any other; if all
    were played, the closest one is repeated. With no playable task at all, any task (the one with
    most public tests) is better than keeping the players in the queue.
    """
    target = target_difficulty(ratings)
    base = Task.objects.filter(playable())
    stages = [
        base.filter(cf_rating__range=(target - config.TASK_WINDOW, target + config.TASK_WINDOW)),
        base.filter(cf_rating__range=(target - config.TASK_WINDOW_WIDE, target + config.TASK_WINDOW_WIDE)),
        base.filter(difficulty_label=label_for(target)),
        base,
    ]
    played = set(
        Battle.objects.filter(ranked=True, participants__user_id__in=list(user_ids)).values_list(
            "task", flat=True
        )
    )
    for skip in (played, set()):
        for stage in stages:
            found = stage.exclude(id__in=skip).order_by("?").values_list("id", flat=True)[:1]
            if found:
                return found[0]
    fallback = Task.objects.order_by("-public_tests_count", "id").values_list("id", flat=True).first()
    if fallback is not None:
        logger.error("No playable task in the catalog, ranked battle gets task %d", fallback)
    return fallback
