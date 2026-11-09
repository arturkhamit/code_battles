# ruff: noqa: S101, S106
"""Migrations 0017/0018 on a database that already holds duplicates: only the surplus goes.
And the stage 3 migrations on a database that already holds profiles and battles."""

import pytest
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor

BEFORE = [("battles", "0016_alter_battle_type")]


def latest():
    return MigrationExecutor(connection).loader.graph.leaf_nodes()


def migrate(targets):
    executor = MigrationExecutor(connection)
    executor.migrate(targets)
    return executor.loader.project_state(targets).apps  # the models as they were then


@pytest.mark.django_db(transaction=True)
def test_duplicates_are_removed_before_the_unique_constraints_arrive():
    old = migrate(BEFORE)
    try:
        User, Battle, Participant = (
            old.get_model(app, model)
            for app, model in (("accounts", "User"), ("battles", "Battle"), ("battles", "Participant"))
        )
        u1 = User.objects.create(username="u1", email="u1@example.com", password="x")
        u2 = User.objects.create(username="u2", email="u2@example.com", password="x")
        new_battle = lambda code: Battle.objects.create(  # noqa: E731
            creator=u1, task=1, max_participants=2, invite_code=code
        )
        b1, b2, b3, b4 = new_battle("dup"), new_battle("dup"), new_battle(""), new_battle("ok")

        def row(battle, user, role):
            return Participant.objects.create(battle=battle, user=user, role=role).pk

        row(b1, u1, "spectator")
        first_player = row(b1, u1, "player")  # wins over the older spectator row ...
        row(b1, u1, "player")  # ... and over the younger player row
        oldest_spectator = row(b1, u2, "spectator")  # only spectators: the oldest stays
        row(b1, u2, "spectator")
        single = row(b2, u1, "player")  # no duplicate: untouched
        row(b3, u2, "spectator")
        later_player = row(b3, u2, "player")  # the player is younger but still wins
        assert Participant.objects.count() == 8

        migrate(latest())  # 0017/0018 and everything after

        from apps.battles.models import Battle as NewBattle  # noqa: PLC0415
        from apps.battles.models import Participant as NewParticipant  # noqa: PLC0415

        assert set(NewParticipant.objects.values_list("id", flat=True)) == {
            first_player, oldest_spectator, single, later_player,
        }  # fmt: skip
        assert sorted(NewParticipant.objects.values_list("battle_id", "user_id")) == sorted(
            {(b1.pk, u1.pk), (b1.pk, u2.pk), (b2.pk, u1.pk), (b3.pk, u2.pk)}
        )
        codes = dict(NewBattle.objects.values_list("id", "invite_code"))
        assert codes[b1.pk] == "dup"  # the oldest battle keeps its code
        assert codes[b4.pk] == "ok"
        assert codes[b2.pk] not in ("", "dup")
        assert codes[b3.pk] != ""
        assert len(set(codes.values())) == 4
        assert all(len(code) <= 6 for code in codes.values())
        assert NewBattle.objects.get(pk=b1.pk).is_private is False

        with pytest.raises(IntegrityError), transaction.atomic():
            NewParticipant.objects.create(battle_id=b1.pk, user_id=u1.pk)
        with pytest.raises(IntegrityError), transaction.atomic():
            NewBattle.objects.create(creator_id=u1.pk, task=1, max_participants=2, invite_code="ok")
    finally:
        migrate(latest())


@pytest.mark.django_db(transaction=True)
def test_stage3_migrations_keep_the_data_and_move_the_default_rating_to_1200():
    """Additive columns (ranked stats, rated_at, left_at) and the 1000 -> 1200 data step."""
    before = [
        ("accounts", "0008_profile_avatar_blank_user_last_login"),
        ("battles", "0018_open_lobbies_unique_participants"),
        ("ratings", "0001_initial"),
    ]
    old = migrate(before)
    try:
        User, Profile, Battle, Participant = (
            old.get_model(app, model)
            for app, model in (
                ("accounts", "User"), ("accounts", "Profile"),
                ("battles", "Battle"), ("battles", "Participant"),
            )
        )  # fmt: skip
        users = [
            User.objects.create(username=f"m{i}", email=f"m{i}@example.com", password="x")
            for i in range(4)
        ]
        for user, rating in zip(users, (1000, None, 1337, 1000), strict=True):
            Profile.objects.create(user=user, rating=rating, avatar="http://a/b.png")
        battle = Battle.objects.create(creator=users[0], task=1, max_participants=2, ranked=False)
        Participant.objects.create(battle=battle, user=users[0], status="disconnected")

        migrate(latest())

        from apps.accounts.models import Profile as NewProfile  # noqa: PLC0415
        from apps.battles.models import Battle as NewBattle  # noqa: PLC0415
        from apps.battles.models import Participant as NewParticipant  # noqa: PLC0415

        profiles = {p.user_id: p for p in NewProfile.objects.all()}
        assert [profiles[u.pk].rating for u in users] == [1200, 1200, 1337, 1200]
        assert all(p.avatar == "http://a/b.png" for p in profiles.values())
        assert all(
            (p.ranked_games, p.ranked_wins, p.ranked_draws, p.ranked_losses, p.peak_rating)
            == (0, 0, 0, 0, 1200)
            for p in profiles.values()
        )
        assert NewBattle.objects.get(pk=battle.pk).rated_at is None
        row = NewParticipant.objects.get(battle_id=battle.pk)
        assert (row.status, row.left_at) == ("disconnected", None)
    finally:
        migrate(latest())


@pytest.mark.django_db(transaction=True)
def test_pre_stage3_code_can_still_write_on_the_new_schema():
    """Deploy window between migrate and the container swap, and any rollback: the old code
    inserts profiles, battles and participants without the stage 3 columns."""
    migrate(latest())
    # the models as the old code sees them: their INSERTs name only the pre-stage-3 columns
    old = MigrationExecutor(connection).loader.project_state(
        [
            ("accounts", "0008_profile_avatar_blank_user_last_login"),
            ("battles", "0018_open_lobbies_unique_participants"),
            ("ratings", "0001_initial"),
        ]
    ).apps  # fmt: skip
    User, Profile, Battle, Participant = (
        old.get_model(app, model)
        for app, model in (
            ("accounts", "User"), ("accounts", "Profile"),
            ("battles", "Battle"), ("battles", "Participant"),
        )
    )  # fmt: skip
    user = User.objects.create(username="old", email="old@example.com", password="x")
    Profile.objects.create(user=user, avatar="http://a/b.png")
    battle = Battle.objects.create(creator=user, task=1, max_participants=2)
    Participant.objects.create(battle=battle, user=user)

    from apps.accounts.models import Profile as NewProfile  # noqa: PLC0415

    p = NewProfile.objects.get(user_id=user.pk)
    assert (p.ranked_games, p.ranked_wins, p.ranked_draws, p.ranked_losses, p.peak_rating) == (
        0, 0, 0, 0, 1200,
    )  # fmt: skip
