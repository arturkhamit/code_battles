"""manage.py rate_pending_battles: rate finished ranked battles whose rating was not applied.

A calculation that failed does not fail the finish, so the battle waits here (or for the next
finish callback). Oldest first, because the ratings build on each other. Safe to repeat.
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.battles.models import Battle
from apps.battles.services.common import lock_battle
from apps.ratings.services import apply_battle_result


class Command(BaseCommand):
    help = "Apply the rating of finished ranked battles that have none yet."

    def handle(self, *args, **options):
        pending = Battle.objects.filter(
            ranked=True, status=Battle.Status.FINISHED, rated_at__isnull=True
        ).order_by("end_time", "id")
        done = failed = 0
        for battle_id in list(pending.values_list("pk", flat=True)):
            try:
                with transaction.atomic():
                    apply_battle_result(lock_battle(battle_id))
            except Exception as exc:
                failed += 1
                self.stderr.write(f"battle {battle_id}: {exc!r}")
            else:
                done += 1
        self.stdout.write(f"Rated {done} battle(s), {failed} failed.")
        if failed:
            raise SystemExit(1)
