from datetime import timedelta

import pytest
import redis
from django.utils import timezone

from apps.accounts.models import Profile
from apps.matchmaking import queue
from apps.tasks.models import Task


@pytest.fixture(autouse=True)
def mm_redis(settings, monkeypatch):
    """The queue on the tests' own Redis database (the one the throttle tests flush too)."""
    location = settings.CACHES["default"]["LOCATION"]
    if not location.endswith(f"/{settings.TEST_REDIS_DB}"):
        raise RuntimeError(f"Refusing to flush {location}: not the test Redis database.")
    client = redis.Redis.from_url(location, decode_responses=True)
    client.flushdb()
    monkeypatch.setattr(queue, "rds", client)
    return client


@pytest.fixture
def clock(monkeypatch):
    """A clock for the queue (milliseconds) that only moves when the test says so."""

    class Clock:
        ms = 1_000_000_000_000

        def advance(self, seconds):
            self.ms += int(seconds * 1000)

    c = Clock()
    monkeypatch.setattr(queue, "now_ms", lambda: c.ms)
    return c


@pytest.fixture
def playable_task(db):
    return Task.objects.create(
        id=500, name="mm", description="d", cf_rating=950,
        public_tests={"input": ["1"], "output": ["1"]},
    )  # fmt: skip


@pytest.fixture
def player(make_user):
    """player(rating=1200, games=0) -> user with a profile."""

    def make(rating=1200, games=0):
        user = make_user()
        Profile.objects.create(user=user, rating=rating, ranked_games=games)
        return user

    return make


@pytest.fixture
def running_battle(make_battle):
    def make(user, *, minutes_ago=1, duration=30, ranked=False, status="active", **fields):
        from apps.battles.models import Participant  # noqa: PLC0415

        battle = make_battle(
            creator=user, ranked=ranked, status=status, duration=duration,
            start_time=timezone.now() - timedelta(minutes=minutes_ago) if status == "active" else None,
            **fields,
        )  # fmt: skip
        Participant.objects.create(battle=battle, user=user, status="playing")
        return battle

    return make
