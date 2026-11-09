# ruff: noqa: S106
import itertools
import json

import pytest
from django.core.cache import cache
from infrastructure.messaging import battle_events
from rest_framework.test import APIClient

from apps.battles.models import Battle, Participant
from apps.tasks.models import Task


@pytest.fixture(autouse=True)
def _fresh_throttle_counters(settings):
    """Empty the Django cache (throttle counters) before every test.

    cache.clear() is FLUSHDB, so refuse to run it on anything but the tests' own Redis
    database (config/settings/test.py).
    """
    location = settings.CACHES["default"]["LOCATION"]
    if not location.endswith(f"/{settings.TEST_REDIS_DB}"):
        raise RuntimeError(f"Refusing to flush {location}: not the test Redis database.")
    cache.clear()


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user(
        username="player_one", email="player.one@example.com", password="S3cure-pass!"
    )


@pytest.fixture
def task(db):
    """Battles can only be created on a task that exists."""
    return Task.objects.create(id=1, name="162_A", description="d", cf_rating=800)


@pytest.fixture
def make_user(django_user_model):
    numbers = itertools.count(1)

    def make():
        n = next(numbers)
        return django_user_model.objects.create_user(
            username=f"user_{n}", email=f"user{n}@example.com", password="S3cure-pass!"
        )

    return make


@pytest.fixture
def make_battle(task, make_user):
    def make(creator=None, **fields):
        fields = {"type": "1v1", "task": task.id, "duration": 15, "max_participants": 2, **fields}
        return Battle.objects.create(creator=creator or make_user(), **fields)

    return make


@pytest.fixture
def ranked(make_battle, make_user):
    """A ranked pending duel with both players already seated (as matchmaking leaves it)."""
    a, b = make_user(), make_user()
    battle = make_battle(creator=a, ranked=True, is_private=True)
    for u in (a, b):
        Participant.objects.create(battle=battle, user=u)
    return battle, a, b


@pytest.fixture(autouse=True)
def published(monkeypatch):
    """Events that would go to Redis, as (battle_id, event). Nothing leaves the process."""
    sent = []

    def record(channel, payload):
        sent.append((int(channel.split(":")[1]), json.loads(payload)))

    monkeypatch.setattr(battle_events.redis_client, "publish", record)
    return sent


@pytest.fixture
def internal(api, settings, django_capture_on_commit_callbacks):
    """Call an internal endpoint as FastAPI does. The on_commit hooks run when the call
    ends, as they would after a real commit (the test itself never commits)."""

    def call(method, path, body=None):
        auth = {"HTTP_AUTHORIZATION": f"Bearer {settings.INTERNAL_API_TOKEN}"}
        with django_capture_on_commit_callbacks(execute=True):
            if method == "get":
                return api.get(path, **auth)
            return getattr(api, method)(path, body or {}, format="json", **auth)

    return call
