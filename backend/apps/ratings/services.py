import logging
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from infrastructure.messaging.battle_events import notify_rating_changes

from apps.accounts.models import Profile
from apps.battles.models import Battle, Participant
from apps.battles.services.common import lock_battle
from apps.ratings import config, elo
from apps.ratings.models import RatingChange

logger = logging.getLogger(__name__)

User = get_user_model()
Outcome = RatingChange.Outcome


def compute_places(winner_id, players) -> dict[int, tuple[int, str]]:
    """players: [(user_id, left)] -> {user_id: (place, outcome)}.

    Only what the system really knows, the winner is whoever FastAPI reported:
    the winner is first, always (even if his socket closed before the finish); the others who
    stayed share the next place; those who left share the last one. Without a winner the ones
    who stayed share first place (a draw); if everybody left, everybody is equal.
    """
    ids = [uid for uid, _ in players]
    winner = winner_id if winner_id in ids else None
    leavers = [uid for uid, left in players if left and uid != winner]
    stayers = [uid for uid in ids if uid not in leavers and uid != winner]

    places: dict[int, int] = {}
    nxt = 1
    if winner is not None:
        places[winner] = nxt
        nxt += 1
    for uid in stayers:
        places[uid] = nxt
    if stayers:
        nxt += 1
    for uid in leavers:
        places[uid] = 1 if nxt == 1 else nxt  # everybody left: everybody is equal

    firsts = sum(1 for p in places.values() if p == 1)
    out = {}
    for uid, place in places.items():
        if uid in leavers and place != 1:
            outcome = Outcome.LEFT
        elif place == 1:
            outcome = Outcome.WIN if firsts == 1 else Outcome.DRAW
        else:
            outcome = Outcome.LOSS
        out[uid] = (place, outcome)
    return out


def _left(battle: Battle, left_at) -> bool:
    """Gone for good, not a connection that dropped just before the end."""
    if left_at is None:
        return False
    ends = [t for t in (battle.end_time and battle.end_time.timestamp(), battle.deadline) if t]
    return not ends or min(ends) - left_at.timestamp() >= config.LEAVE_GRACE_S


def _pair_scale(battle, ids) -> float:
    """Anti-farm for duels: the n-th rated duel of the same two players within ANTI_FARM_HOURS."""
    a, b = ids
    since = timezone.now() - timedelta(hours=config.ANTI_FARM_HOURS)
    n = (
        Battle.objects.filter(ranked=True, type=Battle.Type.DUEL, rated_at__gte=since)
        .filter(rating_changes__user_id=a)
        .filter(rating_changes__user_id=b)
        .exclude(pk=battle.pk)
        .count()
    )
    return config.ANTI_FARM_SCALE.get(n, 0.0)


def _lock_profiles(user_ids) -> dict[int, Profile]:
    missing = set(user_ids) - set(Profile.objects.filter(user_id__in=user_ids).values_list("user_id", flat=True))
    if missing:  # a user without a profile (a superuser): create it with the defaults
        Profile.objects.bulk_create([Profile(user_id=uid) for uid in missing], ignore_conflicts=True)
    # fixed order: two battles with shared players cannot deadlock on the profile rows
    locked = Profile.objects.select_for_update().filter(user_id__in=user_ids).order_by("user_id")
    return {p.user_id: p for p in locked}


def apply_battle_result(battle: Battle) -> list[RatingChange]:
    """Rate a finished ranked battle once. Call inside transaction.atomic() with the battle
    row locked (finish_battle does). Returns the rows made ([] for a void or a repeat).

    Idempotent twice over: `battle.rated_at` and the unique (battle, user) of RatingChange.
    """
    if not battle.ranked or battle.rated_at is not None:
        return []

    now = timezone.now()
    players = list(
        Participant.objects.filter(battle=battle, role=Participant.Role.PLAYER)
        .order_by("user_id")
        .values_list("user_id", "left_at")
    )
    if len(players) < 2 or battle.start_time is None:  # void: nothing to compare, rating untouched
        Battle.objects.filter(pk=battle.pk).update(rated_at=now)
        battle.rated_at = now
        logger.info("Battle %d is void for the rating (players=%d)", battle.pk, len(players))
        return []

    ids = [uid for uid, _ in players]
    places = compute_places(battle.winner_id, [(uid, _left(battle, left)) for uid, left in players])
    profiles = _lock_profiles(ids)
    duel_scale = _pair_scale(battle, ids) if battle.type == Battle.Type.DUEL and len(ids) == 2 else 1.0

    raw = elo.compute(
        [
            {
                "user_id": uid,
                "rating": profiles[uid].rating or config.START,
                "games": profiles[uid].ranked_games,
                "rank": places[uid][0],
            }
            for uid in ids
        ]
    )

    changes = []
    for uid in ids:
        profile = profiles[uid]
        place, outcome = places[uid]
        before = profile.rating or config.START
        scale = duel_scale * (config.DRAW_SCALE if outcome == Outcome.DRAW else 1.0)
        after = elo.new_rating(before, raw[uid], scale)
        changes.append(
            RatingChange(
                battle=battle,
                user_id=uid,
                place=place,
                outcome=outcome,
                rating_before=before,
                rating_after=after,
                delta=after - before,
                k_factor=elo.k_factor(profile.ranked_games, before),
                scale=scale,
                games_before=profile.ranked_games,
            )
        )
        profile.rating = after
        profile.peak_rating = max(profile.peak_rating, after)
        profile.ranked_games += 1
        if outcome == Outcome.WIN:
            profile.ranked_wins += 1
        elif outcome == Outcome.DRAW:
            profile.ranked_draws += 1
        else:
            profile.ranked_losses += 1

    RatingChange.objects.bulk_create(changes)
    Profile.objects.bulk_update(
        profiles.values(),
        ["rating", "peak_rating", "ranked_games", "ranked_wins", "ranked_draws", "ranked_losses"],
    )
    Battle.objects.filter(pk=battle.pk).update(rated_at=now)
    battle.rated_at = now

    names = dict(User.objects.filter(pk__in=ids).values_list("pk", "username"))
    notify_rating_changes(
        battle.pk,
        [
            {
                "user_id": c.user_id,
                "username": names.get(c.user_id, ""),
                "place": c.place,
                "outcome": c.outcome,
                "rating_before": c.rating_before,
                "rating_after": c.rating_after,
                "delta": c.delta,
            }
            for c in changes
        ],
    )
    logger.info("Battle %d rated: %s", battle.pk, {c.user_id: c.delta for c in changes})
    return changes


def rate_battle(battle: Battle) -> None:
    """apply_battle_result that never raises: a failed calculation must not fail the finish
    (FastAPI would retry the callback forever). The savepoint undoes its half-done writes;
    `rate_pending_battles` or a repeated finish callback tries again."""
    try:
        with transaction.atomic():
            apply_battle_result(battle)
    except Exception:
        logger.exception("Rating of battle %d failed, it stays unrated", battle.pk)


def void_battle_rating(battle_id: int) -> int:
    """Take the rating of a battle back (admin repair of a bad battle). Returns the number of
    players restored. The battle stays marked as processed (`rated_at` set, no rows), so
    rate_pending_battles does not rate it again. Later battles are not recalculated."""
    with transaction.atomic():
        battle = lock_battle(battle_id)
        rows = list(battle.rating_changes.order_by("user_id"))
        if not rows:
            return 0
        profiles = _lock_profiles([r.user_id for r in rows])
        battle.rating_changes.all().delete()
        for row in rows:
            profile = profiles[row.user_id]
            profile.rating = (profile.rating or config.START) - row.delta
            profile.ranked_games = max(0, profile.ranked_games - 1)
            field = {
                Outcome.WIN: "ranked_wins",
                Outcome.DRAW: "ranked_draws",
            }.get(row.outcome, "ranked_losses")
            setattr(profile, field, max(0, getattr(profile, field) - 1))
            best = RatingChange.objects.filter(user_id=row.user_id).aggregate(m=Max("rating_after"))["m"]
            profile.peak_rating = max(config.START, best or 0, profile.rating)
        Profile.objects.bulk_update(
            profiles.values(),
            ["rating", "peak_rating", "ranked_games", "ranked_wins", "ranked_draws", "ranked_losses"],
        )
        logger.warning("Rating of battle %d voided for users %s", battle_id, sorted(profiles))
        return len(rows)
