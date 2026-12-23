"""The queue in Redis. Nothing here touches the database.

  mm:ticket:{uid}  hash  mode, rating, games, joined_ms     EX TICKET_TTL, renewed by every poll
  mm:q:{mode}      zset  uid, score = joined_ms             order of waiting
  mm:match:{uid}   str   battle id ("0" while it is being created)   EX MATCH_TTL
  mm:done:{uid}    str   "timeout"                          EX 30
  mm:pair:{a}:{b}  int   matches of the pair in 24 h        EX PAIR_TTL
  mm:cooldown:{uid} str  missed a found match               EX NO_SHOW_COOLDOWN_S
  mm:tick, mm:hk   locks

Every change that must not interleave (join, cancel, taking players into a match) is one Lua
script, so a cancel and a tick can never both win.
"""

import time
from dataclasses import dataclass

from infrastructure.redis.client import redis_client as rds

from apps.matchmaking import config

PLACEHOLDER = "0"  # mm:match value between "taken from the queue" and "battle exists"
DONE_TTL = 30


def now_ms() -> int:
    return int(time.time() * 1000)


def _ticket_key(uid) -> str:
    return f"mm:ticket:{uid}"


def _queue_key(mode) -> str:
    return f"mm:q:{mode}"


@dataclass
class Ticket:
    uid: int
    mode: str
    rating: int
    games: int
    joined_ms: int

    def waited(self, now: int) -> float:
        return max(0.0, (now - self.joined_ms) / 1000)


def _ticket(uid, h: dict) -> Ticket | None:
    if not h:
        return None
    return Ticket(int(uid), h["mode"], int(h["rating"]), int(h["games"]), int(h["joined_ms"]))


JOIN = """
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('HSET', KEYS[1], 'mode', ARGV[1], 'rating', ARGV[2], 'games', ARGV[3], 'joined_ms', ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[5])
redis.call('ZADD', KEYS[2], ARGV[4], ARGV[6])
redis.call('DEL', KEYS[3])
return 1
"""

CANCEL = """
local mode = redis.call('HGET', KEYS[1], 'mode')
if not mode then return 0 end
redis.call('ZREM', 'mm:q:' .. mode, ARGV[1])
redis.call('DEL', KEYS[1])
return 1
"""

# All or none: if any player is gone (cancelled, expired, taken) nothing is removed and the
# missing ones are returned. On success the players leave the queue and get the placeholder.
CAPTURE = """
local missing = {}
for i = 3, #ARGV do
  if not redis.call('ZSCORE', KEYS[1], ARGV[i]) or redis.call('EXISTS', 'mm:ticket:' .. ARGV[i]) == 0 then
    missing[#missing + 1] = ARGV[i]
  end
end
if #missing > 0 then return missing end
for i = 3, #ARGV do
  redis.call('ZREM', KEYS[1], ARGV[i])
  redis.call('DEL', 'mm:ticket:' .. ARGV[i])
  redis.call('SET', 'mm:match:' .. ARGV[i], ARGV[1], 'EX', ARGV[2])
end
return missing
"""


def join(uid: int, mode: str, rating: int, games: int) -> bool:
    """False if the player already has a ticket."""
    return bool(
        rds.eval(
            JOIN, 3, _ticket_key(uid), _queue_key(mode), f"mm:done:{uid}",
            mode, rating, games, now_ms(), config.TICKET_TTL, uid,
        )  # fmt: skip
    )


def cancel(uid: int) -> bool:
    """True if the ticket was removed (False: there was none, or a match took it)."""
    return bool(rds.eval(CANCEL, 1, _ticket_key(uid), uid))


def get_ticket(uid: int) -> Ticket | None:
    return _ticket(uid, rds.hgetall(_ticket_key(uid)))


def heartbeat(uid: int) -> bool:
    return bool(rds.expire(_ticket_key(uid), config.TICKET_TTL))


def size(mode: str) -> int:
    return rds.zcard(_queue_key(mode))


def load_queue(mode: str) -> list[Ticket]:
    """Waiting players, longest wait first. Members whose ticket expired are dropped."""
    members = rds.zrange(_queue_key(mode), 0, 499)
    if not members:
        return []
    pipe = rds.pipeline(transaction=False)
    for uid in members:
        pipe.hgetall(_ticket_key(uid))
    tickets, stale = [], []
    for uid, h in zip(members, pipe.execute(), strict=True):
        ticket = _ticket(uid, h)
        (tickets if ticket else stale).append(ticket or uid)
    if stale:
        rds.zrem(_queue_key(mode), *stale)
    return sorted(tickets, key=lambda t: (t.joined_ms, t.uid))


def capture(mode: str, tickets: list[Ticket]) -> list[int]:
    """Take the players out of the queue for a match. Returns the uids that were not there
    anymore (then nothing was taken)."""
    missing = rds.eval(
        CAPTURE, 1, _queue_key(mode), PLACEHOLDER, config.MATCH_TTL, *[t.uid for t in tickets]
    )
    return [int(uid) for uid in missing]


def restore(tickets: list[Ticket]) -> None:
    """The match could not be made: the players go back with their old place in the line."""
    pipe = rds.pipeline()
    for t in tickets:
        key = _ticket_key(t.uid)
        pipe.hset(key, mapping={"mode": t.mode, "rating": t.rating, "games": t.games, "joined_ms": t.joined_ms})
        pipe.expire(key, config.TICKET_TTL)
        pipe.zadd(_queue_key(t.mode), {str(t.uid): t.joined_ms})
        pipe.delete(f"mm:match:{t.uid}")
    pipe.execute()


def set_match(uid: int, battle_id: int) -> None:
    rds.set(f"mm:match:{uid}", battle_id, ex=config.MATCH_TTL)


def get_match(uid: int) -> str | None:
    return rds.get(f"mm:match:{uid}")


def clear_match(uid: int) -> None:
    rds.delete(f"mm:match:{uid}")


def mark_timeout(uid: int) -> None:
    rds.set(f"mm:done:{uid}", "timeout", ex=DONE_TTL)


def timed_out(uid: int) -> bool:
    return rds.exists(f"mm:done:{uid}") == 1


def start_cooldown(uid: int) -> None:
    rds.set(f"mm:cooldown:{uid}", "1", ex=config.NO_SHOW_COOLDOWN_S)


def cooldown_left(uid: int) -> int:
    """Seconds; 0 = free to search."""
    return max(0, rds.ttl(f"mm:cooldown:{uid}"))


def _pair_key(a, b) -> str:
    return f"mm:pair:{min(a, b)}:{max(a, b)}"


def pair_counts(pairs: list[tuple[int, int]]) -> list[int]:
    if not pairs:
        return []
    pipe = rds.pipeline(transaction=False)
    for a, b in pairs:
        pipe.get(_pair_key(a, b))
    return [int(v or 0) for v in pipe.execute()]


def pair_incr(a: int, b: int) -> None:
    key = _pair_key(a, b)
    pipe = rds.pipeline()
    pipe.incr(key)
    pipe.expire(key, config.PAIR_TTL)
    pipe.execute()


def lock(name: str, ms: int) -> bool:
    return bool(rds.set(f"mm:{name}", 1, nx=True, px=ms))
