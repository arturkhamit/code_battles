from django.db import migrations
from django.db.models import Q

START_RATING = 1200


def to_start_rating(apps, schema_editor):
    """Nobody has a ranked history yet: every untouched profile (NULL or the old default 1000)
    starts from 1200. Profiles that already played ranked games are left alone."""
    Profile = apps.get_model("accounts", "Profile")
    Profile.objects.filter(Q(rating__isnull=True) | Q(rating=1000), ranked_games=0).update(
        rating=START_RATING
    )


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0009_profile_ranked_stats"),
    ]

    operations = [
        # not reversible in data terms (the old value was a placeholder): reverse is a no-op
        migrations.RunPython(to_start_rating, migrations.RunPython.noop),
    ]
