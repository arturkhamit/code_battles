# ruff: noqa: S101, S106
"""The queue and the matchmaker on a real Redis (the tests' database) and Postgres."""

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import connections

from apps.battles.models import Battle, Participant
from apps.matchmaking import matchmaker, queue, services
from apps.tasks.models import Task

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _task(playable_task):
    return playable_task


@pytest.fixture
def tick(mm_redis):
    """Ticks without the one-second lock (the clock of the tests is fake)."""

    def run():
        mm_redis.delete("mm:tick")
        return matchmaker.tick()

    return run


def join(user, mode="duel"):
    return services.join(user.pk, mode)


# --- duel -------------------------------------------------------------------


def test_two_players_in_the_window_get_a_ranked_private_battle(player, clock, tick):
    a, b = player(1200), player(1250)
    join(a), join(b)

    (battle_id,) = tick()

    battle = Battle.objects.get(pk=battle_id)
    assert (battle.ranked, battle.is_private, battle.status, battle.type) == (True, True, "pending", "1v1")
    assert (battle.max_participants, battle.duration, battle.task) == (2, 30, 500)
    assert battle.creator_id == min(a.pk, b.pk)
    assert sorted(battle.participants.values_list("user_id", "role", "status")) == sorted(
        [(a.pk, "player", "waiting"), (b.pk, "player", "waiting")]
    )
    for u in (a, b):
        body = services.status(u.pk)
        assert (body["status"], body["battle_id"]) == ("matched", battle_id)
    assert services.status(a.pk)["opponents"] == [{"username": b.username, "rating": 1250}]
    assert queue.size("duel") == 0


def test_players_outside_the_window_wait_and_meet_when_it_widens(player, clock, tick):
    a, c = player(1200), player(1800)
    join(a), join(c)

    assert tick() == []
    clock.advance(44)  # window is 100 + 50 * 8 = 500 < 600
    assert tick() == []
    assert services.status(a.pk, tick=False)["window"] == 500
    clock.advance(1)  # 45 s: no limit
    assert "window" not in services.status(a.pk, tick=False)
    assert len(tick()) == 1


def test_the_window_needs_both_players_to_agree(player, clock, tick):
    a = player(1200)
    join(a)
    clock.advance(40)  # a's window is 450
    b = player(1600)
    join(b)  # b just arrived: his window is 100
    assert tick() == []
    clock.advance(10)
    assert tick() == []  # a is unlimited now, b's window is only 200
    clock.advance(35)
    assert len(tick()) == 1


def test_the_closest_rating_is_chosen(player, clock, tick):
    a, far, near = player(1200), player(1290), player(1210)
    join(a), join(far), join(near)
    (battle_id,) = tick()
    assert set(Battle.objects.get(pk=battle_id).participants.values_list("user_id", flat=True)) == {a.pk, near.pk}
    assert queue.size("duel") == 1


def test_a_player_in_one_queue_only_and_a_second_join_changes_nothing(player, clock):
    a = player()
    first = join(a, "duel")
    again = join(a, "ffa")
    assert first["status"] == again["status"] == "searching"
    assert again["mode"] == "duel"
    assert (queue.size("duel"), queue.size("ffa")) == (1, 0)
    assert queue.get_ticket(a.pk).joined_ms == queue.now_ms()


def test_cancel_removes_the_ticket_and_the_player_is_not_matched(player, clock, tick):
    a, b = player(), player()
    join(a), join(b)
    body, cancelled = services.leave(a.pk)
    assert (body, cancelled) == ({"status": "idle"}, True)
    assert tick() == [] and queue.size("duel") == 1
    assert services.status(a.pk)["status"] == "idle"


def test_cancel_after_the_match_reports_the_match(player, clock, tick):
    a, b = player(), player()
    join(a), join(b)
    (battle_id,) = tick()
    body, cancelled = services.leave(a.pk)
    assert cancelled is False
    assert (body["status"], body["battle_id"]) == ("matched", battle_id)


def test_an_expired_ticket_is_not_matched_and_leaves_the_queue(player, clock, tick, mm_redis):
    a, b = player(), player()
    join(a), join(b)
    mm_redis.delete(f"mm:ticket:{a.pk}")  # what the 20 s expiry does

    assert tick() == []
    assert queue.size("duel") == 1  # the orphan was dropped from the zset
    assert queue.get_ticket(b.pk) is not None


def test_a_ticket_expires_by_itself_without_polls(player, clock, mm_redis):
    a = player()
    join(a)
    mm_redis.pexpire(f"mm:ticket:{a.pk}", 1)
    import time  # noqa: PLC0415

    time.sleep(0.05)
    assert services.status(a.pk, tick=False)["status"] == "idle"


def test_polling_keeps_the_ticket_alive(player, clock, mm_redis):
    a = player()
    join(a)
    mm_redis.pexpire(f"mm:ticket:{a.pk}", 5000)
    services.status(a.pk, tick=False)
    assert mm_redis.ttl(f"mm:ticket:{a.pk}") > 10


def test_searching_longer_than_the_limit_times_out_once_then_idle_after_join(player, clock):
    a = player()
    join(a)
    clock.advance(121)
    assert services.status(a.pk)["status"] == "timeout"
    assert services.status(a.pk)["status"] == "timeout"  # the client may poll again
    assert queue.size("duel") == 0
    assert join(a)["status"] == "searching"  # a new search starts clean
    assert services.status(a.pk, tick=False)["waited_seconds"] == 0


def test_the_status_of_a_searching_player(player, clock):
    a, _ = player(1234), join(player(), "ffa")
    body = join(a)
    clock.advance(12)
    body = services.status(a.pk, tick=False)
    assert body == {
        "status": "searching", "mode": "duel", "waited_seconds": 12, "rating": 1234,
        "queue_size": 1, "expires_in": 108, "window": 200,
    }  # fmt: skip


def test_the_same_pair_is_not_matched_a_fourth_time_in_a_day(player, clock, tick):
    a, b = player(), player()
    for _ in range(3):
        join(a), join(b)
        clock.advance(31)  # a recent rival is only avoided for 30 s
        (battle_id,) = tick()
        Battle.objects.filter(pk=battle_id).update(status="finished")
    join(a), join(b)
    clock.advance(100)
    assert tick() == []
    c = player()
    join(c)
    assert len(tick()) == 1  # a (the oldest) takes the other candidate


def test_a_recent_rival_is_avoided_while_the_wait_is_short(player, clock, tick):
    a, b = player(1200), player(1200)
    join(a), join(b)
    Battle.objects.filter(pk=tick()[0]).update(status="finished")
    c = player(1290)
    join(a), join(b), join(c)
    (battle_id,) = tick()  # a has met b: c is taken although he is farther
    assert set(Battle.objects.get(pk=battle_id).participants.values_list("user_id", flat=True)) == {a.pk, c.pk}


# --- ffa --------------------------------------------------------------------


def test_four_in_ffa_make_one_battle_for_four(player, clock, tick):
    users = [player(1200 + 10 * i) for i in range(4)]
    for u in users:
        join(u, "ffa")
    (battle_id,) = tick()
    battle = Battle.objects.get(pk=battle_id)
    assert (battle.type, battle.max_participants, battle.participants.count()) == ("group", 4, 4)
    assert queue.size("ffa") == 0


def test_three_in_ffa_wait_twenty_seconds_for_a_fourth(player, clock, tick):
    users = [player() for _ in range(3)]
    for u in users:
        join(u, "ffa")
    assert tick() == []
    clock.advance(19)
    assert tick() == []
    clock.advance(1)
    (battle_id,) = tick()
    battle = Battle.objects.get(pk=battle_id)
    assert (battle.max_participants, battle.participants.count()) == (3, 3)


def test_a_fifth_ffa_player_waits_for_the_next_match(player, clock, tick):
    users = [player() for _ in range(5)]
    for u in users:
        join(u, "ffa")
    assert len(tick()) == 1
    assert queue.size("ffa") == 1


def test_two_in_ffa_never_match(player, clock, tick):
    for _ in range(2):
        join(player(), "ffa")
    clock.advance(100)
    assert tick() == []


def test_duel_and_ffa_queues_do_not_mix(player, clock, tick):
    join(player(), "duel")
    join(player(), "ffa")
    clock.advance(100)
    assert tick() == []


# --- failures and races -----------------------------------------------------


def test_a_failed_transaction_puts_the_tickets_back_in_the_old_order(player, clock, tick, monkeypatch):
    a, b = player(), player()
    join(a)
    clock.advance(3)
    join(b)

    def boom(*args, **kwargs):
        raise RuntimeError("db is down")

    with monkeypatch.context() as m:
        m.setattr(matchmaker, "create_battle", boom)
        assert tick() == []

    assert Battle.objects.count() == 0 and Participant.objects.count() == 0
    assert [t.uid for t in queue.load_queue("duel")] == [a.pk, b.pk]
    assert queue.get_match(a.pk) is None
    assert len(tick()) == 1  # the next tick succeeds


def test_a_catalog_without_playable_tasks_keeps_the_players_waiting(player, clock, tick, playable_task):
    a, b = player(), player()
    join(a), join(b)
    playable_task.delete()
    assert tick() == []
    assert queue.size("duel") == 2


def test_a_catalog_without_playable_tasks_still_gets_a_battle_with_a_fallback_task(
    player, clock, tick, playable_task
):
    a, b = player(), player()
    join(a), join(b)
    Task.objects.filter(pk=playable_task.pk).update(input_file="input.txt")  # no longer playable
    (battle_id,) = tick()
    assert Battle.objects.get(pk=battle_id).task == playable_task.pk


def test_a_player_who_cancelled_between_load_and_capture_stays_out(player, clock, mm_redis, monkeypatch):
    a, b, c = player(1200), player(1200), player(1210)
    join(a), join(b), join(c)
    real = queue.capture
    calls = []

    def capture_after_cancel(mode, group):
        if not calls:  # b cancels right before the first capture
            calls.append(1)
            queue.cancel(b.pk)
        return real(mode, group)

    monkeypatch.setattr(queue, "capture", capture_after_cancel)
    mm_redis.delete("mm:tick")
    (battle_id,) = matchmaker.tick()

    players = set(Battle.objects.get(pk=battle_id).participants.values_list("user_id", flat=True))
    assert b.pk not in players and len(players) == 2


def race(fns):
    barrier = threading.Barrier(len(fns))

    def run(fn):
        try:
            barrier.wait(timeout=10)
            return fn()
        finally:
            connections.close_all()

    with ThreadPoolExecutor(len(fns)) as pool:
        return list(pool.map(run, fns))


@pytest.mark.django_db(transaction=True)
def test_parallel_ticks_make_one_battle_not_two(player, clock, mm_redis):
    a, b = player(), player()
    join(a), join(b)

    # without the lock: only the all-or-none capture stands between the ticks and a duplicate
    results = race([lambda: matchmaker._tick_mode("duel") for _ in range(6)])

    assert sum(len(r) for r in results) == 1
    assert Battle.objects.count() == 1
    assert Participant.objects.count() == 2


@pytest.mark.django_db(transaction=True)
def test_the_tick_lock_admits_one_tick_at_a_time(player, clock, mm_redis):
    a, b = player(), player()
    join(a), join(b)
    results = race([matchmaker.tick for _ in range(6)])
    assert sum(len(r) for r in results) == 1
    assert Battle.objects.count() == 1


@pytest.mark.django_db(transaction=True)
def test_cancel_racing_with_the_tick_either_wins_cleanly(player, clock, mm_redis):
    for _ in range(5):
        mm_redis.flushdb()
        Battle.objects.all().delete()
        a, b = player(), player()
        join(a), join(b)
        mm_redis.delete("mm:tick")
        _, cancel_result = race([lambda: matchmaker.tick(), lambda uid=a.pk: services.leave(uid)])
        body, cancelled = cancel_result
        if cancelled:  # the cancel won: no battle, b still waits
            assert Battle.objects.count() == 0 and queue.size("duel") == 1
        else:  # the match won: a is told about it
            assert body["status"] == "matched" and Battle.objects.count() == 1


# --- housekeeping -----------------------------------------------------------


def test_housekeeping_deletes_old_empty_ranked_lobbies_only(make_battle, make_user):
    from datetime import timedelta  # noqa: PLC0415

    from django.utils import timezone  # noqa: PLC0415

    old = timezone.now() - timedelta(minutes=4)
    stale = make_battle(ranked=True)
    young = make_battle(ranked=True)
    unranked = make_battle(ranked=False)
    running = make_battle(ranked=True, status="active")
    Battle.objects.filter(pk__in=[stale.pk, unranked.pk, running.pk]).update(created_at=old)

    assert matchmaker.housekeeping() == 1
    assert set(Battle.objects.values_list("pk", flat=True)) == {young.pk, unranked.pk, running.pk}


@pytest.mark.parametrize("call", [services.status, services.peek])
def test_a_match_made_between_the_match_and_ticket_reads_is_not_reported_idle(
    player, clock, tick, monkeypatch, call
):
    """QA round 2: capture() between the two reads made both look empty -> idle -> polling stopped."""
    a, b = player(), player()
    join(a), join(b)
    real = queue.get_ticket
    reads = []

    def racing_get_ticket(uid):
        reads.append(uid)
        if uid == a.pk and len(reads) == (2 if call is services.status else 1):
            tick()  # the neighbour's poll captures both tickets right now
        return real(uid)

    monkeypatch.setattr(queue, "get_ticket", racing_get_ticket)
    assert call(a.pk, **({"tick": False} if call is services.status else {}))["status"] == "matched"
