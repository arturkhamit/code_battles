from redis.exceptions import RedisError
from rest_framework import serializers, status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.matchmaking import config, services
from apps.matchmaking.throttles import QueueJoinThrottle, QueueStatusThrottle


class QueueUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Matchmaking is temporarily unavailable."
    default_code = "matchmaking_unavailable"


class QueueSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=config.MODES)


class QueueView(APIView):
    """/api/matchmaking/queue/

    POST {"mode": "duel"|"ffa"}: join; 200 with the status (also when already searching),
        409 {code: "already_in_battle", battle_id} or {code: "cooldown", retry_after}, 400 bad mode.
    GET: status {status: idle|searching|matched|timeout, mode, waited_seconds, window, rating,
        queue_size, expires_in, battle_id, opponents}. Poll every ~2 s: each call keeps the
        ticket alive and lets the matchmaker run.
    DELETE: leave; 200 {status: "idle"}, 409 {status: "matched", battle_id, ...} if a match
        already took the player.
    A Redis outage is 503.
    """

    def get_throttles(self):
        throttle = QueueStatusThrottle if self.request.method == "GET" else QueueJoinThrottle
        return [throttle()]

    def handle_exception(self, exc):
        if isinstance(exc, RedisError):
            exc = QueueUnavailable()
        return super().handle_exception(exc)

    def get(self, request):
        return Response(services.status(request.user.pk))

    def post(self, request):
        serializer = QueueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            body = services.join(request.user.pk, serializer.validated_data["mode"])
        except services.AlreadyInBattle as busy:
            return Response(
                {"code": "already_in_battle", "battle_id": busy.battle_id},
                status=status.HTTP_409_CONFLICT,
            )
        except services.Cooldown as wait:
            return Response(
                {"code": "cooldown", "retry_after": wait.seconds}, status=status.HTTP_409_CONFLICT
            )
        return Response(body)

    def delete(self, request):
        body, cancelled = services.leave(request.user.pk)
        return Response(body, status=status.HTTP_200_OK if cancelled else status.HTTP_409_CONFLICT)
