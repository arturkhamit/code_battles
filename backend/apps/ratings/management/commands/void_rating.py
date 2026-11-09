"""manage.py void_rating <battle_id>: take back the rating of one battle (admin repair).

Subtracts the stored delta from every player, removes the rating rows and the stats of the
battle. The battle stays marked as processed. Later battles are not recalculated.
"""

from django.core.management.base import BaseCommand, CommandError
from rest_framework.exceptions import NotFound

from apps.ratings.services import void_battle_rating


class Command(BaseCommand):
    help = "Undo the rating change of one battle."

    def add_arguments(self, parser):
        parser.add_argument("battle_id", type=int)

    def handle(self, *args, battle_id, **options):
        try:
            restored = void_battle_rating(battle_id)
        except NotFound:
            raise CommandError(f"Battle {battle_id} does not exist.") from None
        self.stdout.write(f"Battle {battle_id}: {restored} player(s) restored.")
