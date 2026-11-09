import pytest
import redis
from django.core.cache.backends.redis import RedisCache
from infrastructure.messaging import battle_events

from apps.battles.throttles import BattleCreateThrottle, InviteLookupThrottle


@pytest.fixture
def redis_down(monkeypatch):
    """Redis refuses connections: both the event publisher and the throttle counters."""
    dead = "redis://127.0.0.1:1/0"  # nothing listens on port 1
    monkeypatch.setattr(
        battle_events, "redis_client", redis.Redis.from_url(dead, socket_connect_timeout=1)
    )
    for throttle in (BattleCreateThrottle, InviteLookupThrottle):
        monkeypatch.setattr(throttle, "cache", RedisCache(dead, {}))
