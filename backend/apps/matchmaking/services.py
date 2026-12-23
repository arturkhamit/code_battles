"""What the API does with the queue: join, status (heartbeat + tick), cancel."""

import logging
import time
from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import Profile
from apps.battles.models import Battle, Participant
from apps.battles.services.create_battle import MAX_DURATION
from apps.matchmaking import config, matchmaker, queue
from apps.ratings import config as rating_config

logger = logging.getLogger(__name__)


class AlreadyInBattle(Exception):
    """The player is in a battle that keeps him out of the queue (409 already_in_battle)."""

    def __init__(self, battle_id):
        super().__init__(f"already in battle {battle_id}")
        self.battle_id = battle_id


class Cooldown(Exception):
    """The player missed a found match and has to wait (409 cooldown)."""

    def __init__(self, seconds):
        super().__init__(f"cooldown {seconds} s")
        self.seconds = seconds


def find_blocking_battle(user_id: int) -> int | None:
    """The battle that keeps a player out of the queue: one that is running (and not stuck past
    its time plus a grace period), or a ranked lobby younger than PENDING_RANKED_MAX_AGE_S.
    Unranked lobbies do not block: abandoned ones would lock ranked out."""
    now = timezone.now()
    mine = Battle.objects.filter(participants__user_id=user_id, participants__role=Participant.Role.PLAYER)

    fresh_lobby = (
        mine.filter(
            ranked=True,
            status=Battle.Status.PENDING,
            created_at__gt=now - timedelta(seconds=config.PENDING_RANKED_MAX_AGE_S),
        )
        .order_by("-id")
        .values_list("pk", flat=True)
        .first()
    )
    if fresh_lobby:
        return fresh_lobby

    grace = timedelta(minutes=config.STALE_ACTIVE_GRACE_MIN)
    running = mine.filter(
        status=Battle.Status.ACTIVE, start_time__gt=now - timedelta(minutes=MAX_DURATION) - grace
    ).values_list("pk", "start_time", "duration")
    for pk, start, minutes in running:
        if start + timedelta(minutes=minutes or MAX_DURATION) + grace > now:
            return pk
    return None


def _profile_numbers(user_id: int) -> tuple[int, int]:
    profile = Profile.objects.filter(user_id=user_id).only("rating", "ranked_games").first()
    if profile is None:
        return rating_config.START, 0
    return profile.rating or rating_config.START, profile.ranked_games


def _live_match(user_id: int) -> str | None:
    """mm:match of the player if that battle is still on; a stale key is dropped."""
    value = queue.get_match(user_id)
    if value is None or value == queue.PLACEHOLDER:
        return value
    if Battle.objects.filter(
        pk=value, status__in=[Battle.Status.PENDING, Battle.Status.ACTIVE]
    ).exists():
        return value
    queue.clear_match(user_id)
    return None


def _matched(user_id: int, battle_id: int) -> dict:
    rivals = (
        Participant.objects.filter(battle_id=battle_id, role=Participant.Role.PLAYER)
        .exclude(user_id=user_id)
        .select_related("user", "user__profile")
        .order_by("id")
    )
    return {
        "status": "matched",
        "battle_id": battle_id,
        "opponents": [
            {
                "username": p.user.username,
                "rating": (getattr(p.user, "profile", None) and p.user.profile.rating) or rating_config.START,
            }
            for p in rivals
        ],
    }


def _searching(ticket: queue.Ticket, now: int) -> dict:
    wait = ticket.waited(now)
    win = matchmaker.window(wait)
    body = {
        "status": "searching",
        "mode": ticket.mode,
        "waited_seconds": int(wait),
        "rating": ticket.rating,
        "queue_size": queue.size(ticket.mode),
        "expires_in": max(0, int(config.SEARCH_TIMEOUT - wait)),
    }
    if win != float("inf"):  # unlimited: the key is left out
        body["window"] = int(win)
    return body


def peek(user_id: int) -> dict:
    """Status without heartbeat and tick: {status, mode}. A match whose battle is over is idle."""
    for _ in range(2):  # the same ticket-for-match swap race as in status()
        value = _live_match(user_id)
        if value is not None:
            return {"status": "searching" if value == queue.PLACEHOLDER else "matched", "mode": None}
        ticket = queue.get_ticket(user_id)
        if ticket:
            return {"status": "searching", "mode": ticket.mode}
    return {"status": "idle", "mode": None}


def status(user_id: int, *, tick: bool = True) -> dict:
    """The poll: keeps the ticket alive, lets the matchmaker run, reports where the player is."""
    ticket = queue.get_ticket(user_id)
    if ticket is not None:
        if ticket.waited(queue.now_ms()) > config.SEARCH_TIMEOUT:
            if queue.cancel(user_id):
                queue.mark_timeout(user_id)
                return {"status": "timeout", "mode": ticket.mode}
        else:
            queue.heartbeat(user_id)
            if tick:
                try:
                    matchmaker.tick()
                except Exception:
                    logger.exception("Matchmaker tick failed")

    # capture() swaps the ticket for mm:match atomically; if that lands between our two reads,
    # both look empty and the client would stop polling a battle it is in, so read once more.
    for _ in range(2):
        match = _live_match(user_id)
        if match == queue.PLACEHOLDER:  # being created right now: still searching for the client
            ticket = ticket or queue.get_ticket(user_id)
            return _searching(ticket, queue.now_ms()) if ticket else {"status": "searching"}
        if match is not None:
            return _matched(user_id, int(match))
        ticket = queue.get_ticket(user_id)
        if ticket is not None:
            return _searching(ticket, queue.now_ms())
    if queue.timed_out(user_id):
        return {"status": "timeout"}
    return {"status": "idle"}


def join(user_id: int, mode: str) -> dict:
    """Idempotent: a player who is searching or matched gets his status back."""
    if queue.get_ticket(user_id) is None and _live_match(user_id) is None:
        battle_id = find_blocking_battle(user_id)
        if battle_id is not None:
            raise AlreadyInBattle(battle_id)
        seconds = queue.cooldown_left(user_id)
        if seconds:
            raise Cooldown(seconds)
        rating, games = _profile_numbers(user_id)
        queue.join(user_id, mode, rating, games)
    return status(user_id, tick=False)


def leave(user_id: int) -> tuple[dict, bool]:
    """Returns (status, cancelled). cancelled=False: a match already took the player."""
    cancelled = queue.cancel(user_id)
    if cancelled:
        return {"status": "idle"}, True
    for _ in range(10):  # a match is being created this very moment: let it finish
        match = _live_match(user_id)
        if match != queue.PLACEHOLDER:
            break
        time.sleep(0.1)
    if match is not None and match != queue.PLACEHOLDER:
        return _matched(user_id, int(match)), False
    if match == queue.PLACEHOLDER:  # still unresolved: report it as searching, the client retries
        return {"status": "searching"}, False
    return {"status": "idle"}, True
