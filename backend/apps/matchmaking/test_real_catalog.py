# ruff: noqa: S101, S106
"""pick_task on the real catalog (backend/tests/tests.json, not in git). Opt-in because the import
takes a while:  CB_REAL_CATALOG=1 pytest apps/matchmaking/test_real_catalog.py -s"""

import os
from collections import Counter

import pytest
from django.core.management import call_command

from apps.battles.models import Battle, Participant
from apps.matchmaking import pick_task as pt
from apps.tasks.management.commands.import_tasks import DEFAULT_PATH
from apps.tasks.models import Task

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.skipif(
        not os.environ.get("CB_REAL_CATALOG") or not DEFAULT_PATH.is_file(),
        reason="set CB_REAL_CATALOG=1 (and have backend/tests/tests.json) to run",
    ),
]

AVERAGES = (800, 1000, 1200, 1500, 2000, 2500)


@pytest.fixture
def catalog():
    call_command("import_tasks", verbosity=0)


def play(user, task_ids):
    """The user has already played these tasks in ranked battles."""
    battles = Battle.objects.bulk_create(
        Battle(creator=user, task=i, ranked=True, max_participants=2) for i in task_ids
    )
    Participant.objects.bulk_create(Participant(battle=b, user=user) for b in battles)


def test_every_average_rating_gets_a_playable_task(catalog, make_user):
    playable = Task.objects.filter(pt.playable())
    buckets = Counter((rating or 0) // 200 * 200 for rating in playable.values_list("cf_rating", flat=True))
    print(f"\ntasks {Task.objects.count()}, playable {playable.count()}")  # noqa: T201
    print("playable by cf_rating bucket:", dict(sorted(buckets.items())))  # noqa: T201
    playable_ids = set(playable.values_list("id", flat=True))
    assert playable_ids

    for average in AVERAGES:
        target = pt.target_difficulty([average])
        window = [playable.filter(cf_rating__range=(target - w, target + w)).count() for w in (150, 300)]
        print(f"average {average}: target {target}, tasks within +-150 / +-300: {window}")  # noqa: T201
        for _ in range(40):
            assert pt.pick_task([1, 2], [average - 100, average + 100]) in playable_ids

    veteran = make_user()  # played everything near each target, then everything playable
    for average in AVERAGES:
        target = pt.target_difficulty([average])
        play(veteran, playable.filter(cf_rating__range=(target - 300, target + 300)).values_list("id", flat=True))
        assert pt.pick_task([veteran.pk], [average]) in playable_ids
    play(veteran, playable_ids)
    for average in AVERAGES:
        assert pt.pick_task([veteran.pk], [average]) in playable_ids  # repeats rather than hangs
