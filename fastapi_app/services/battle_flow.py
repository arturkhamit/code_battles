"""Battle state kept in Redis (so it survives a restart of this process): deadline, finished flag,
meta (the task of the battle, from Django), the time-up timers and the idle clean-up.

  battle:{id}:deadline  epoch seconds, set on start (TTL 24 h), removed when the battle ends
  battle:{id}:finished  "1" once the result is decided; SET NX makes "solved" and "time up"
                        race safely, also between workers
  battle:{id}:meta      hash {task_id}: the only source of the task a submission is judged on
  battle:{id}:idle_ttl  expires 5 minutes after the last socket left -> Django deletes the battle
  battle:{id}:autostart "1" (SET NX) once a ranked battle is being auto-started: one starter only

reconcile() puts lost time-up timers back every RECONCILE_INTERVAL seconds.

Ranked battles (matchmaking) add two more in-process timers (lost on a restart: Django then removes an unstarted battle itself and rates a leaver as the loser; the
forfeit timers are re-armed when somebody reconnects to the running battle):
  no-show  armed by the first player who arrives; if the others do not, the battle is deleted
  forfeit  armed when a player leaves a running battle; the last one standing wins
"""

import asyncio
import logging
import re
import time
from contextlib import suppress

from core.config import settings
from core.tasks import spawn
from infrastructure.redis.client import get_redis, redis_db
from services import django_callbacks as django
from services.battle_engine import manager

logger = logging.getLogger(__name__)

DEADLINE_TTL = 86400
FINISHED_TTL = 3600
META_TTL = 86400
KEYSPACE_CHECK_INTERVAL = 15.0
RECONCILE_INTERVAL = 15.0

# Decide the battle once, and in the same step queue the result for Django: a process killed right
# after this line loses nothing.
_FINISH = """
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', ARGV[1]) then return 0 end
redis.call('DEL', KEYS[2])
redis.call('RPUSH', KEYS[3], ARGV[2])
return 1
"""

_DEADLINE_KEY = re.compile(r"^battle:(\d+):deadline$")
_IDLE_KEY = re.compile(r"^battle:(\d+):idle_ttl$")

_timers: dict[int, asyncio.Task] = {}
_no_show: dict[int, asyncio.Task] = {}
_forfeits: dict[tuple[int, int], asyncio.Task] = {}

AUTOSTART_TTL = 300


def remaining_seconds(deadline: float) -> float:
    return max(0.0, round(deadline - time.time(), 1))


def started_event(deadline: float, task_id: int | None = None) -> dict:
    """task_id: a ranked battle names its task only now."""
    return {
        "event": "battle_started",
        "data": {"deadline": deadline, "remaining_seconds": remaining_seconds(deadline), "task_id": task_id},
    }


# --- meta -----------------------------------------------------------------------------------


async def save_meta(battle_id: int, task_id: int | None) -> None:
    if task_id is None:
        return
    redis = get_redis()
    key = f"battle:{battle_id}:meta"
    await redis.hset(key, "task_id", task_id)
    await redis.expire(key, META_TTL)


async def get_task_id(battle_id: int) -> int | None:
    value = await get_redis().hget(f"battle:{battle_id}:meta", "task_id")
    return int(value) if value is not None else None


# --- start / finish -------------------------------------------------------------------------


async def begin(battle_id: int, deadline: float, task_id: int | None) -> None:
    await save_meta(battle_id, task_id)
    await get_redis().set(f"battle:{battle_id}:deadline", deadline, ex=DEADLINE_TTL)
    arm_timer(battle_id, deadline)
    _cancel(_no_show.pop(battle_id, None))
    await manager.publish(battle_id, started_event(deadline, task_id))


async def finish_battle(
    battle_id: int, winner_id: int | None, winner_username: str | None, reason: str
) -> bool:
    """Decide the battle once. False if somebody (another socket, the timer) already did."""
    entry = django.outbox_entry(battle_id, winner_id)
    if not await get_redis().eval(
        _FINISH, 3, f"battle:{battle_id}:finished", f"battle:{battle_id}:deadline", django.OUTBOX_KEY,
        FINISHED_TTL, entry,
    ):
        return False
    timer = _timers.pop(battle_id, None)
    _cancel(timer)
    for key in [k for k in _forfeits if k[0] == battle_id]:
        _cancel(_forfeits.pop(key))

    spawn(django.deliver(entry), name=f"finish-{battle_id}")  # now, not at the worker's next round
    await manager.publish(
        battle_id,
        {
            "event": "battle_finished",
            "data": {
                "winner_id": winner_id,
                "winner_username": winner_username,
                "reason": reason,
            },
        },
    )
    logger.info(
        "Battle finished: %s", reason,
        extra={"battle_id": battle_id, "user_id": winner_id},
    )
    return True


def _cancel(task: asyncio.Task | None) -> None:
    if task is not None and task is not asyncio.current_task():
        task.cancel()


# --- time-up timers -------------------------------------------------------------------------


def arm_timer(battle_id: int, deadline: float) -> None:
    timer = _timers.get(battle_id)
    if timer and not timer.done():
        return
    _timers[battle_id] = spawn(_time_up(battle_id, deadline), name=f"timer-{battle_id}")


async def _time_up(battle_id: int, deadline: float) -> None:
    try:
        delay = deadline - time.time()
        if delay > 0:
            await asyncio.sleep(delay)
        await finish_battle(battle_id, None, None, "time_up")
    finally:
        if _timers.get(battle_id) is asyncio.current_task():
            del _timers[battle_id]


async def rearm_timers() -> int:
    """Put a timer back on every battle that has a deadline in Redis: after a restart of this
    process, or when Redis failed at the very moment the time was up."""
    redis = get_redis()
    armed = 0
    async for key in redis.scan_iter(match="battle:*:deadline", count=200):
        match = _DEADLINE_KEY.match(key)
        raw = await redis.get(key) if match else None
        if raw is None:
            continue
        battle_id = int(match.group(1))
        if await redis.exists(f"battle:{battle_id}:finished"):
            await redis.delete(key)
            continue
        if battle_id not in _timers:
            arm_timer(battle_id, float(raw))
            armed += 1
    if armed:
        logger.info("Re-armed %d battle timers", armed)
    return armed


async def recover_started() -> None:
    """A battle Django runs and Redis knows nothing about (its start got lost on the way back, or
    Redis lost its data) would never end: put it back on the clock."""
    redis = get_redis()
    # decided, Django has not taken the result yet: the finished flag may expire before it does.
    # Read before the list: a result delivered in between is off that list
    decided = await django.queued_results()
    for battle in await django.active_battles():
        battle_id = battle["id"]
        if battle_id in decided:
            continue
        if not await redis.exists(f"battle:{battle_id}:deadline", f"battle:{battle_id}:finished"):
            logger.warning("Recovered a running battle", extra={"battle_id": battle_id})
            await begin(battle_id, float(battle["deadline"]), battle.get("task_id"))


async def reconcile() -> None:
    """Run under supervise(): the first round is the recovery after a restart."""
    while True:
        await rearm_timers()
        try:
            await recover_started()
        except django.DjangoError as exc:
            logger.warning("Running battles not checked: %s", exc)
        await asyncio.sleep(RECONCILE_INTERVAL)


def cancel_timers() -> None:
    for registry in (_timers, _no_show, _forfeits):
        for timer in list(registry.values()):
            timer.cancel()
        registry.clear()


# --- ranked: auto-start, no-show, forfeit ---------------------------------------------------


async def ranked_player_arrived(conn, assigned) -> None:
    """A player's socket is registered in a ranked battle. Pending: the first arrival arms the
    no-show timer, the last one starts the battle (the creator needs no Start button).
    Running: he is back, so his forfeit timer is off."""
    battle_id = conn.battle_id
    if assigned.battle_status != "pending":
        _cancel(_forfeits.pop((battle_id, conn.user_id), None))
        await _rearm_forfeits(battle_id)
        return
    if battle_id not in _no_show:
        _no_show[battle_id] = spawn(_no_show_timer(battle_id), name=f"no-show-{battle_id}")
    present = sum(1 for c in manager.local_sockets.get(battle_id, {}).values() if c.role == "player")
    if present >= assigned.max_participants:  # shortcut: sockets of this process, one worker (DK-3)
        await _autostart(battle_id, assigned.creator_id)


async def _autostart(battle_id: int, creator_id: int) -> None:
    redis = get_redis()
    key = f"battle:{battle_id}:autostart"
    if not await redis.set(key, "1", nx=True, ex=AUTOSTART_TTL):
        return
    try:
        data = await django.start_battle(battle_id, creator_id)
    except django.DjangoError as exc:
        logger.warning("Auto-start refused: %s", exc, extra={"battle_id": battle_id})
        await redis.delete(key)
        return
    deadline = data.get("deadline")
    if not isinstance(deadline, (int, float)):
        logger.error("Auto-start: Django returned no deadline", extra={"battle_id": battle_id})
        return
    await begin(battle_id, float(deadline), data.get("task_id"))


async def _no_show_timer(battle_id: int) -> None:
    try:
        await asyncio.sleep(settings.RANKED_NOSHOW_SECONDS)
        redis = get_redis()
        if await redis.exists(f"battle:{battle_id}:autostart", f"battle:{battle_id}:deadline"):
            return
        try:
            players = (await django.battle_state(battle_id))["players"]
            absent = [p["user_id"] for p in players if not manager.user_present(battle_id, p["user_id"])]
            await django.delete_battle(battle_id, absent)  # Django deletes pending battles only
        except django.DjangoError as exc:
            if exc.status != 404:
                logger.warning("No-show battle not deleted: %s", exc, extra={"battle_id": battle_id})
                return
        await manager.publish(
            battle_id, {"event": "match_cancelled", "data": {"reason": "opponent_no_show"}}
        )
        await redis.delete(f"battle:{battle_id}:meta")
        logger.info("Ranked battle cancelled: no-show", extra={"battle_id": battle_id})
    finally:
        if _no_show.get(battle_id) is asyncio.current_task():
            del _no_show[battle_id]


async def ranked_player_left(battle_id: int, user_id: int) -> None:
    """A player left a ranked battle (Django has been told). If it is running, start his forfeit clock."""
    redis = get_redis()
    if not await redis.exists(f"battle:{battle_id}:deadline") or await redis.exists(
        f"battle:{battle_id}:finished"
    ):
        return
    key = (battle_id, user_id)
    _cancel(_forfeits.pop(key, None))
    _forfeits[key] = spawn(_forfeit_timer(battle_id, user_id), name=f"forfeit-{battle_id}-{user_id}")


async def _rearm_forfeits(battle_id: int) -> None:
    """After a restart the forfeit timers are gone. Somebody is back in a running battle: if
    Django says exactly one player is still in it, start the clock of everyone who left."""
    try:
        state = await django.battle_state(battle_id)
    except django.DjangoError as exc:
        logger.warning("Forfeit re-arm failed: %s", exc, extra={"battle_id": battle_id})
        return
    if state.get("status") != "active":
        return
    players = state["players"]
    if sum(1 for p in players if p["status"] == "playing" and p["left_at"] is None) != 1:
        return
    for p in players:
        gone = p["left_at"] is not None and not manager.user_present(battle_id, p["user_id"])
        if gone and (battle_id, p["user_id"]) not in _forfeits:
            await ranked_player_left(battle_id, p["user_id"])


async def _forfeit_timer(battle_id: int, user_id: int) -> None:
    try:
        await asyncio.sleep(settings.RANKED_FORFEIT_SECONDS)
        if manager.user_present(battle_id, user_id):
            return
        try:
            state = await django.battle_state(battle_id)
        except django.DjangoError as exc:
            logger.warning("Forfeit check failed: %s", exc, extra={"battle_id": battle_id})
            return
        if state.get("status") != "active":
            return
        in_game = [p for p in state["players"] if p["status"] == "playing" and p["left_at"] is None]
        if len(in_game) == 1:  # more than one: the battle goes on, Django rates the leavers last
            await finish_battle(battle_id, in_game[0]["user_id"], in_game[0]["username"], "forfeit")
    finally:
        if _forfeits.get((battle_id, user_id)) is asyncio.current_task():
            del _forfeits[(battle_id, user_id)]


# --- idle clean-up (Redis keyspace events) --------------------------------------------------


async def ensure_keyspace_events() -> None:
    """Idle expiry reaches us as a keyevent: Redis must have E (keyevent) and x (expired) on.
    A restarted Redis forgets the setting, so this runs again after every reconnect."""
    redis = get_redis()
    try:
        current = (await redis.config_get("notify-keyspace-events")).get("notify-keyspace-events", "")
        if "E" in current and ("x" in current or "A" in current):
            return
        await redis.config_set("notify-keyspace-events", "".join(sorted(set(current) | {"E", "x"})))
        logger.info("notify-keyspace-events enabled")
    except Exception as exc:
        logger.warning(
            "Could not enable keyspace notifications: %s. "
            "Start Redis with --notify-keyspace-events Ex", exc,
        )


async def idle_listener() -> None:
    """Run under supervise(). Plain `async for pubsub.listen()` would never notice that a
    restarted Redis lost the keyspace setting while redis-py quietly re-subscribed."""
    await ensure_keyspace_events()
    pubsub = get_redis().pubsub()
    last_check = time.monotonic()
    try:
        await pubsub.subscribe(f"__keyevent@{redis_db()}__:expired")
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=5.0)
            if time.monotonic() - last_check > KEYSPACE_CHECK_INTERVAL:
                await ensure_keyspace_events()
                last_check = time.monotonic()
            if message is None:
                continue
            match = _IDLE_KEY.match(message["data"])
            if match:
                await _delete_idle_battle(int(match.group(1)))
    finally:
        with suppress(Exception):
            await pubsub.aclose()


async def _delete_idle_battle(battle_id: int) -> None:
    logger.info("Idle timer expired, deleting battle", extra={"battle_id": battle_id})
    try:
        await django.delete_battle(battle_id)
    except django.DjangoError as exc:
        if exc.status != 404:
            # 409: the battle is running or over, its deadline timer must stay; 5xx: nothing
            # was deleted. Either way keep the keys.
            logger.warning("Idle battle not deleted: %s", exc, extra={"battle_id": battle_id})
            return
    redis = get_redis()
    for suffix in ("deadline", "finished", "meta"):
        await redis.delete(f"battle:{battle_id}:{suffix}")
