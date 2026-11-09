"""Forming matches. tick() is a plain function: today the queue status endpoint calls it on
every poll (at most once a second thanks to a lock); it can move unchanged into a
`manage.py run_matchmaker` loop when the load grows.
"""

import logging
import math
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from apps.battles.models import Battle, Participant
from apps.battles.services.create_battle import create_battle
from apps.matchmaking import config, queue
from apps.matchmaking.pick_task import pick_task

logger = logging.getLogger(__name__)

User = get_user_model()


def window(wait_s: float) -> float:
    """How far apart in rating two players may be after waiting wait_s seconds each."""
    if wait_s >= config.WINDOW_OPEN_AFTER:
        return math.inf
    steps = int(wait_s // config.WINDOW_STEP_EVERY_S)
    return min(config.WINDOW_MAX, config.WINDOW_BASE + config.WINDOW_STEP * steps)


def _near(anchor: queue.Ticket, other: queue.Ticket, now: int) -> bool:
    """Both players accept the gap."""
    gap = abs(anchor.rating - other.rating)
    return gap <= min(window(anchor.waited(now)), window(other.waited(now)))


def _pick_duel(anchor, others, now):
    near = sorted((o for o in others if _near(anchor, o, now)), key=lambda o: abs(o.rating - anchor.rating))
    counts = queue.pair_counts([(anchor.uid, o.uid) for o in near])
    for other, met in zip(near, counts, strict=True):
        if met >= config.PAIR_LIMIT:
            continue  # farming: not with this one today
        if met and anchor.waited(now) < config.REPEAT_AVOID_WAIT:
            continue  # a recent rival: first look for somebody else
        return [anchor, other]
    return None


def _pick_ffa(anchor, others, now):
    near = sorted((o for o in others if _near(anchor, o, now)), key=lambda o: abs(o.rating - anchor.rating))
    group = [anchor, *near[: config.FFA_MAX - 1]]
    if len(group) == config.FFA_MAX or (
        len(group) >= config.FFA_MIN and anchor.waited(now) >= config.FFA_FILL_WAIT
    ):
        return group
    return None


def _create_match(mode: str, group: list[queue.Ticket]) -> Battle:
    """One transaction: the battle and its seated players. The lowest id is the creator."""
    ids = sorted(t.uid for t in group)
    ratings = {t.uid: t.rating for t in group}
    task = pick_task(ids, [ratings[i] for i in ids])
    if task is None:
        raise LookupError("no playable task in the catalog")
    with transaction.atomic():
        users = {u.pk: u for u in User.objects.filter(pk__in=ids)}
        if len(users) != len(ids):
            raise LookupError("a player no longer exists")
        battle = create_battle(
            users[ids[0]],
            ranked=True,
            type=Battle.Type.DUEL if mode == "duel" else Battle.Type.GROUP,
            duration=config.RANKED_DURATION_MIN,
            task=task,
            max_participants=len(ids),
            is_private=True,
        )
        Participant.objects.bulk_create(
            Participant(battle=battle, user=users[i], role=Participant.Role.PLAYER, status=Participant.Status.WAITING)
            for i in ids
        )
    return battle


def _make_match(mode: str, group: list[queue.Ticket]) -> int | None | list:
    """Take the players out of the queue and build the battle. Returns the battle id; a list of
    uids if somebody was no longer waiting (nothing taken); None if building failed (the
    players are back in the queue)."""
    gone = queue.capture(mode, group)
    if gone:
        return gone
    try:
        battle = _create_match(mode, group)
    except Exception:
        logger.exception("Match of %s could not be created, players go back to the queue", [t.uid for t in group])
        queue.restore(group)
        return None
    for t in group:
        queue.set_match(t.uid, battle.pk)
    if mode == "duel":
        queue.pair_incr(group[0].uid, group[1].uid)
    logger.info("Match %s: battle %d, players %s", mode, battle.pk, [t.uid for t in group])
    return battle.pk


def _tick_mode(mode: str) -> list[int]:
    now = queue.now_ms()
    waiting = queue.load_queue(mode)
    pick = _pick_duel if mode == "duel" else _pick_ffa
    created = []
    taken: set[int] = set()
    for anchor in waiting:  # the one waiting longest anchors the match
        if anchor.uid in taken:
            continue
        while True:
            others = [t for t in waiting if t.uid != anchor.uid and t.uid not in taken]
            group = pick(anchor, others, now)
            if group is None:
                break
            result = _make_match(mode, group)
            if isinstance(result, list):  # somebody left a moment ago: forget them, try again
                taken.update(result)
                if anchor.uid in result:
                    break
                continue
            if result is not None:
                created.append(result)
                taken.update(t.uid for t in group)
            else:
                taken.update(t.uid for t in group)  # failed: let the next tick try
            break
    return created


def housekeeping() -> int:
    """Ranked lobbies nobody came to are deleted (FastAPI's no-show timer is the fast path)."""
    cutoff = timezone.now() - timedelta(seconds=config.PENDING_RANKED_MAX_AGE_S)
    deleted, _ = Battle.objects.filter(
        ranked=True, status=Battle.Status.PENDING, created_at__lt=cutoff
    ).delete()
    return deleted


def tick() -> list[int]:
    """Make the matches that can be made now. Returns the battle ids. Safe to call from many
    processes: a lock admits one tick a second and capturing players is all-or-none."""
    if not queue.lock("tick", config.TICK_LOCK_MS):
        return []
    created = []
    for mode in config.MODES:
        created += _tick_mode(mode)
    if queue.lock("hk", config.HOUSEKEEPING_EVERY_S * 1000):
        housekeeping()
    return created
