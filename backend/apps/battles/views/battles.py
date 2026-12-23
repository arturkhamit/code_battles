from rest_framework.response import Response
from rest_framework.views import APIView

from apps.battles.models import Battle
from apps.battles.permissions import IsInternalService


class ActiveBattlesView(APIView):
    """GET /internal/battles/active/ -> [{id, deadline: epoch seconds, task_id}], every running battle.

    FastAPI compares it with its timers, so a battle whose start it missed still ends in time.
    """

    authentication_classes = []
    permission_classes = [IsInternalService]

    def get(self, request):
        battles = Battle.objects.filter(status=Battle.Status.ACTIVE).only("start_time", "duration", "task")
        return Response([{"id": b.pk, "deadline": b.deadline, "task_id": b.task} for b in battles if b.deadline])
