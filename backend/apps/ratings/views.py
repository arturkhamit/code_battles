"""GET /api/ratings/...: leaderboard, profiles, history and the result of a battle.

The leaderboard and the player pages are public (a link can be shared); `me/` and the result
of a battle need a login. Public pages show usernames only: never an email or an id.
"""

from django.db.models import Case, Count, F, OuterRef, Subquery, Value, When
from django.shortcuts import get_object_or_404
from redis.exceptions import RedisError
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Profile, User
from apps.battles.models import Battle, Participant
from apps.battles.serializers.battle_lobby import TASK_BRIEF_FIELDS, task_brief
from apps.matchmaking import services as matchmaking
from apps.ratings import config, leagues, selectors
from apps.ratings.authentication import OptionalJWTAuthentication
from apps.ratings.models import RatingChange
from apps.ratings.pagination import RatingsPagination
from apps.ratings.services import compute_places
from apps.ratings.throttles import LeaderboardThrottle, RatingsReadThrottle
from apps.tasks.models import Task

FORM_LETTER = {"win": "W", "loss": "L", "left": "L", "draw": "D"}
RECENT_FORM = 10
HISTORY_MAX = 200
HISTORY_DEFAULT = 100


class PublicReadView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [OptionalJWTAuthentication]  # a bad token is no token here
    throttle_classes = [RatingsReadThrottle]


def _user_or_404(username) -> User:
    return get_object_or_404(User, username=username)


def _profile_payload(user, profile) -> dict:
    return {
        **selectors.stats(user.username, profile, selectors.own_rank(profile)),
        "avatar": (profile.avatar if profile else "") or "",
        "member_since": user.account_created,
        "next_league": leagues.next_league((profile.rating if profile else None) or config.START),
    }


class LeaderboardView(APIView):
    """?limit=&offset=&league=bronze|...|master&q=<part of a username>

    {count, next, previous, me: {rank, rating, games} | null, results: [PlayerStats]}.
    Only players with LEADERBOARD_MIN_GAMES ranked games are listed; `rank` is the place in the
    whole table, whatever the filters. `me` is null for anonymous callers and its rank is null
    until the caller has enough games.
    """

    permission_classes = [AllowAny]
    authentication_classes = [OptionalJWTAuthentication]
    throttle_classes = [LeaderboardThrottle]

    def get(self, request):
        profiles = selectors.qualified().select_related("user")
        league = request.query_params.get("league")
        if league:
            if league not in {key for key, _, _ in leagues.LEAGUES}:
                raise ValidationError({"league": "Unknown league."})
            low, high = leagues.league_range(league)
            if low is not None:
                profiles = profiles.filter(rating__gte=low)
            if high is not None:
                profiles = profiles.filter(rating__lt=high)
        q = request.query_params.get("q", "").strip()
        if q:
            profiles = profiles.filter(user__username__icontains=q[:20])

        profiles = profiles.order_by("-rating", "id")
        paginator = RatingsPagination()
        page = paginator.paginate_queryset(profiles, request)
        ranks = selectors.ranks_of({p.rating or config.START for p in page})
        rows = [selectors.stats(p.user.username, p, ranks[p.rating or config.START]) for p in page]
        body = paginator.get_paginated_response(rows).data
        return Response({**body, "me": self._me(request.user)})

    @staticmethod
    def _me(user):
        if not user.is_authenticated:
            return None
        profile = Profile.objects.filter(user=user).first()
        return {
            "rank": selectors.own_rank(profile),
            "rating": (profile.rating if profile else None) or config.START,
            "games": profile.ranked_games if profile else 0,
        }


class MeView(APIView):
    """GET /api/ratings/me/ -> the caller's profile (as players/<username>/)."""

    throttle_classes = [RatingsReadThrottle]

    def get(self, request):
        user = request.user
        profile = Profile.objects.filter(user=user).first()
        try:
            queue = matchmaking.peek(user.pk)
        except RedisError:  # the profile page works without the queue
            queue = {"status": "idle", "mode": None}
        return Response(
            {
                **_profile_payload(user, profile),
                **recent_form(user),
                "queue": queue,
                "active_battle_id": matchmaking.find_blocking_battle(user.pk),
            }
        )


def recent_form(user) -> dict:
    outcomes = (
        RatingChange.objects.filter(user=user)
        .order_by("-created_at", "-id")
        .values_list("outcome", flat=True)[:RECENT_FORM]
    )
    return {"recent_form": [FORM_LETTER[o] for o in outcomes]}  # newest first


class PlayerView(PublicReadView):
    """GET /api/ratings/players/<username>/ -> PlayerStats + avatar, member_since, next_league,
    recent_form (newest first, up to 10 of W/L/D; a battle that was left counts as L)."""

    def get(self, request, username):
        user = _user_or_404(username)
        profile = Profile.objects.filter(user=user).first()
        return Response(
            {
                **_profile_payload(user, profile),
                **recent_form(user),
            }
        )


class HistoryView(PublicReadView):
    """GET /api/ratings/players/<username>/history/?limit=100 (max 200)

    {points: [{battle_id, at, rating, delta}]}, oldest first. The first point is the start
    (battle_id null, delta 0) with the rating before the first listed battle.
    """

    def get(self, request, username):
        user = _user_or_404(username)
        try:
            limit = min(HISTORY_MAX, max(1, int(request.query_params.get("limit", HISTORY_DEFAULT))))
        except ValueError:
            raise ValidationError({"limit": "A whole number is expected."}) from None
        rows = list(RatingChange.objects.filter(user=user).order_by("-created_at", "-id")[:limit])
        rows.reverse()
        points = [
            {"battle_id": r.battle_id, "at": r.created_at, "rating": r.rating_after, "delta": r.delta}
            for r in rows
        ]
        if rows:
            points.insert(
                0,
                {"battle_id": None, "at": user.account_created, "rating": rows[0].rating_before, "delta": 0},
            )
        return Response({"points": points})


class MatchesView(PublicReadView):
    """GET /api/ratings/players/<username>/matches/?limit=&offset=&ranked=true|false&result=win|loss|draw|left

    Finished battles the user played, newest first. A rated battle reports its place and
    outcome; any other one a plain win / loss / draw / left (a leaver is never a winner).
    """

    def get(self, request, username):
        user = _user_or_404(username)
        ranked = request.query_params.get("ranked")
        result = request.query_params.get("result")
        if ranked not in (None, "true", "false"):
            raise ValidationError({"ranked": "Use true or false."})
        if result not in (None, "win", "loss", "draw", "left"):
            raise ValidationError({"result": "Use win, loss, draw or left."})

        mine = Participant.objects.filter(battle=OuterRef("pk"), user=user)
        rated = RatingChange.objects.filter(battle=OuterRef("pk"), user=user)
        players = (
            Participant.objects.filter(battle=OuterRef("pk"), role=Participant.Role.PLAYER)
            .order_by()
            .values("battle")
            .annotate(n=Count("pk"))
            .values("n")
        )
        battles = (
            Battle.objects.filter(
                status=Battle.Status.FINISHED,
                participants__user=user,
                participants__role=Participant.Role.PLAYER,
            )
            .annotate(
                my_left_at=Subquery(mine.values("left_at")[:1]),
                rc_outcome=Subquery(rated.values("outcome")[:1]),
                rc_place=Subquery(rated.values("place")[:1]),
                rc_delta=Subquery(rated.values("delta")[:1]),
                rc_after=Subquery(rated.values("rating_after")[:1]),
                players_total=Subquery(players),
            )
            .annotate(
                my_result=Case(
                    When(rc_outcome__isnull=False, then=F("rc_outcome")),
                    When(winner_id=user.pk, then=Value("win")),
                    When(my_left_at__isnull=False, then=Value("left")),
                    When(winner__isnull=True, then=Value("draw")),
                    default=Value("loss"),
                )
            )
            .order_by("-end_time", "-id")
        )
        if ranked is not None:
            battles = battles.filter(ranked=ranked == "true")
        if result:
            battles = battles.filter(my_result=result)

        paginator = RatingsPagination()
        page = paginator.paginate_queryset(battles, request)
        tasks = Task.objects.only(*TASK_BRIEF_FIELDS).in_bulk({b.task for b in page})
        opponents: dict[int, list] = {}
        for battle_id, name in (
            Participant.objects.filter(battle_id__in=[b.pk for b in page], role=Participant.Role.PLAYER)
            .exclude(user=user)
            .order_by("id")
            .values_list("battle_id", "user__username")
        ):
            opponents.setdefault(battle_id, []).append({"username": name})

        rows = [
            {
                "battle_id": b.pk,
                "finished_at": b.end_time,
                "type": b.type,
                "ranked": b.ranked,
                "task": task_brief(b.task, tasks),
                "result": b.my_result,
                "place": b.rc_place or (1 if b.my_result in ("win", "draw") else 2),
                "players_count": b.players_total or 0,
                "opponents": opponents.get(b.pk, []),
                "rating_delta": b.rc_delta,
                "rating_after": b.rc_after,
            }
            for b in page
        ]
        return paginator.get_paginated_response(rows)


class BattleResultView(APIView):
    """GET /api/ratings/battles/<id>/result/ (a participant of the battle only)

    {battle_id, task_id, ranked, type, status, reason, winner: {username} | null, rated, players: [...]}.
    `rated` is false until the rating of a ranked battle was applied; then the rating fields of
    the players are null. `reason` is derived (solved: there is a winner, time_up: none): a
    forfeit looks like solved here, the WebSocket battle_finished carries the exact reason.
    """

    throttle_classes = [RatingsReadThrottle]

    def get(self, request, battle_id):
        battle = Battle.objects.select_related("winner").filter(pk=battle_id).first()
        if battle is None:
            raise NotFound("Battle not found.")
        if not Participant.objects.filter(battle=battle, user=request.user).exists():
            raise PermissionDenied("Only the participants of a battle can see its result.")

        finished = battle.status == Battle.Status.FINISHED
        participants = list(
            Participant.objects.filter(battle=battle, role=Participant.Role.PLAYER)
            .select_related("user")
            .order_by("id")
        )
        changes = {c.user_id: c for c in battle.rating_changes.all()}
        places = (
            compute_places(battle.winner_id, [(p.user_id, p.left_at is not None) for p in participants])
            if finished
            else {}
        )
        rows = []
        for p in participants:
            c = changes.get(p.user_id)
            place, outcome = (c.place, c.outcome) if c else places.get(p.user_id, (None, None))
            rows.append(
                {
                    "username": p.user.username,
                    "place": place,
                    "outcome": outcome,
                    "rating_before": c.rating_before if c else None,
                    "rating_after": c.rating_after if c else None,
                    "delta": c.delta if c else None,
                    "provisional": (c.games_before + 1 < config.PROVISIONAL_GAMES) if c else None,
                }
            )
        rows.sort(key=lambda r: (r["place"] is None, r["place"] or 0))
        return Response(
            {
                "battle_id": battle.pk,
                "task_id": battle.visible_task,
                "ranked": battle.ranked,
                "type": battle.type,
                "status": battle.status,
                "reason": ("solved" if battle.winner_id else "time_up") if finished else None,
                "winner": {"username": battle.winner.username} if battle.winner_id else None,
                "rated": bool(changes),
                "players": rows,
            }
        )
