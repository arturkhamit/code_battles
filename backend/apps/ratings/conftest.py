import pytest
from django.utils import timezone

from apps.accounts.models import Profile
from apps.battles.models import Participant


@pytest.fixture
def running(make_battle, make_user):
    """running(n=2, ranked=True, ratings=None) -> (battle, [users]): an active battle whose players
    are playing. ratings: start rating per player (profiles are made only when given)."""

    def make(n=2, ranked=True, ratings=None, games=0, kind=None, creator=None):
        users = [make_user() for _ in range(n)]
        if ratings:
            for u, r in zip(users, ratings, strict=True):
                Profile.objects.create(user=u, rating=r, ranked_games=games)
        battle = make_battle(
            creator=creator or users[0],
            ranked=ranked,
            type=kind or ("1v1" if n == 2 else "group"),
            max_participants=n,
            status="active",
            start_time=timezone.now(),
        )
        for u in users:
            Participant.objects.create(battle=battle, user=u, status="playing")
        return battle, users

    return make
