"""Elo for 1v1 and free-for-all. Pure functions: no ORM, no clock."""

import math

from apps.ratings import config


def expected(ra: float, rb: float) -> float:
    return 1 / (1 + 10 ** ((rb - ra) / 400))


def k_factor(games: int, rating: float) -> int:
    if games < config.PROVISIONAL_GAMES:
        return 40
    return 16 if rating >= 2000 else 24


def score(rank_a: int, rank_b: int) -> float:
    """1 for a better place, 0.5 for the same one, 0 for a worse one (lower rank = better)."""
    if rank_a == rank_b:
        return 0.5
    return 1.0 if rank_a < rank_b else 0.0


def compute(players: list[dict]) -> dict[int, float]:
    """players: [{user_id, rating, games, rank}], rank: lower = better, equal = a draw.

    Returns the unrounded delta of each user. Every pair is scored on its own and the sum is
    divided by the number of opponents, so the delta stays within [-K, +K] as in a duel.
    """
    n = len(players)
    out: dict[int, float] = {}
    for a in players:
        total = sum(
            score(a["rank"], b["rank"]) - expected(a["rating"], b["rating"])
            for b in players
            if b is not a
        )
        out[a["user_id"]] = k_factor(a["games"], a["rating"]) * total / (n - 1)
    return out


def round_half_up(x: float) -> int:
    return math.floor(x + 0.5)


def new_rating(before: int, raw_delta: float, scale: float = 1.0) -> int:
    """Rating after a battle: the delta is scaled, rounded and the result kept above the floor."""
    return max(config.FLOOR, before + round_half_up(raw_delta * scale))
