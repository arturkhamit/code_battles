import logging

from redis.exceptions import RedisError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.battles.permissions import IsInternalService
from apps.battles.services.delete_battle import delete_battle
from apps.matchmaking import queue

logger = logging.getLogger(__name__)


class BattleDeleteView(APIView):
    """DELETE /internal/battles/delete/<id>/[?absent=1&absent=2]

    204; 404 unknown, 409 not pending. absent: the players who missed their ranked match, they
    wait before the next search.
    """

    authentication_classes = []
    permission_classes = [IsInternalService]

    def delete(self, request, battle_id):
        absent = [int(uid) for uid in request.query_params.getlist("absent") if uid.isdecimal()]
        delete_battle(battle_id)
        try:
            for uid in absent:
                queue.start_cooldown(uid)
        except RedisError:  # the battle is gone either way
            logger.exception("Cooldown of %s not set", absent)

        return Response(status=status.HTTP_204_NO_CONTENT)
