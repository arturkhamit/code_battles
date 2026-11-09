from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.battles.models import Battle, Participant
from apps.battles.permissions import IsInternalService


class BattleStateView(APIView):
    """GET /internal/battles/<id>/state/

    200 {ranked, status, creator_id, max_participants,
         players: [{user_id, username, status, left_at}]}   (players only, oldest first;
    left_at is an ISO time or null: set while a player is out of a running battle). 404 unknown.
    FastAPI uses it for the forfeit check and the autostart.
    """

    authentication_classes = []
    permission_classes = [IsInternalService]

    def get(self, request, battle_id):
        battle = get_object_or_404(Battle, pk=battle_id)
        players = (
            Participant.objects.filter(battle=battle, role=Participant.Role.PLAYER)
            .select_related("user")
            .order_by("id")
        )
        return Response(
            {
                "ranked": battle.ranked,
                "status": battle.status,
                "creator_id": battle.creator_id,
                "max_participants": battle.max_participants,
                "players": [
                    {
                        "user_id": p.user_id,
                        "username": p.user.username,
                        "status": p.status,
                        "left_at": p.left_at,
                    }
                    for p in players
                ],
            }
        )
