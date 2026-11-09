# ruff: noqa: S101, S106
import pytest

from apps.battles.models import Participant
from apps.matchmaking import pick_task as pt
from apps.tasks.models import Task

pytestmark = pytest.mark.django_db

OK_TESTS = {"input": ["1"], "output": ["1"]}


def make_task(pk, cf_rating, **fields):
    fields = {"public_tests": OK_TESTS, "time_limit": {"seconds": 1, "nanos": 0}, **fields}
    return Task.objects.create(
        id=pk, name=f"t{pk}", description="d", cf_rating=cf_rating, memory_limit_bytes=256 * 1024**2, **fields
    )


def test_target_difficulty_is_the_average_minus_250_within_the_bounds():
    assert pt.target_difficulty([1200, 1200]) == 950
    assert pt.target_difficulty([1000, 1400]) == 950
    assert pt.target_difficulty([300, 400]) == 800
    assert pt.target_difficulty([3500]) == 2400
    assert pt.label_for(1199) == "easy" and pt.label_for(1200) == "medium" and pt.label_for(1900) == "hard"


def test_the_task_comes_from_the_window_around_the_target():
    make_task(1, 800)
    make_task(2, 950)
    make_task(3, 1090)
    make_task(4, 1300)  # outside +-150 of 950
    for _ in range(15):
        assert pt.pick_task([1], [1200, 1200]) in {2, 3, 1}  # 800..1100


def test_the_window_widens_then_falls_back_to_the_label_and_then_to_anything():
    make_task(1, 1200)  # +250 away from 950: only in the wide window
    assert pt.pick_task([1], [1200]) == 1
    Task.objects.all().delete()
    make_task(2, 1150)  # beyond +-300 of 950, label "easy" (<=1200)
    assert pt.pick_task([1], [1200]) == 2
    Task.objects.all().delete()
    make_task(3, 2500)  # no match by rating or label
    assert pt.pick_task([1], [1200]) == 3


def test_unplayable_tasks_are_never_chosen():
    make_task(1, 950, public_tests={"input": [], "output": []})
    make_task(2, 950, input_file="input.txt")
    make_task(3, 950, output_file="output.txt")
    make_task(4, 950, time_limit={"seconds": 60, "nanos": 0})
    Task.objects.create(id=5, name="big", description="d", cf_rating=950, public_tests=OK_TESTS,
                        memory_limit_bytes=8 * 1024**3)  # fmt: skip
    make_task(6, 3000)
    assert pt.pick_task([1], [1200]) == 6


def test_with_nothing_playable_the_task_with_most_tests_is_the_fallback():
    make_task(1, 950, input_file="input.txt")
    make_task(2, 950, input_file="input.txt", public_tests={"input": ["1", "2"], "output": ["1", "2"]})
    assert pt.pick_task([1], [1200]) == 2


def test_an_empty_catalog_gives_none():
    assert pt.pick_task([1], [1200, 1200]) is None


def test_tasks_the_players_already_played_ranked_are_skipped_while_others_remain(make_battle, make_user):
    a, b = make_user(), make_user()
    make_task(10, 950)
    make_task(11, 950)
    played = make_battle(creator=a, ranked=True, task=10)
    for u in (a, b):
        Participant.objects.create(battle=played, user=u)
    unranked = make_battle(creator=a, ranked=False, task=11)
    Participant.objects.create(battle=unranked, user=a)  # unranked history does not count

    assert {pt.pick_task([a.id], [1200]) for _ in range(20)} == {11}
    assert {pt.pick_task([b.id], [1200]) for _ in range(20)} == {11}
    Task.objects.filter(pk=11).delete()
    assert pt.pick_task([a.id], [1200]) == 10  # all played: repeat rather than fail
