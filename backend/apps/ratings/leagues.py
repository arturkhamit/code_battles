"""Leagues are computed from the rating, never stored."""

# (key, label, lowest rating of the league), ascending
LEAGUES = (
    ("bronze", "Bronze", float("-inf")),
    ("silver", "Silver", 1100),
    ("gold", "Gold", 1400),
    ("platinum", "Platinum", 1700),
    ("diamond", "Diamond", 2000),
    ("master", "Master", 2300),
)


def _index(rating: int) -> int:
    return max(i for i, (_, _, low) in enumerate(LEAGUES) if rating >= low)


def league(rating: int) -> dict:
    key, label, _ = LEAGUES[_index(rating)]
    return {"key": key, "label": label}


def next_league(rating: int) -> dict | None:
    i = _index(rating) + 1
    if i >= len(LEAGUES):
        return None
    key, label, low = LEAGUES[i]
    return {"key": key, "label": label, "at": low}


def league_range(key: str) -> tuple[int | None, int | None]:
    """[low, high) of a league as rating bounds, None = open. For filtering in SQL."""
    keys = [k for k, _, _ in LEAGUES]
    i = keys.index(key)
    low = None if i == 0 else LEAGUES[i][2]
    high = LEAGUES[i + 1][2] if i + 1 < len(LEAGUES) else None
    return low, high
