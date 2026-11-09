from django.conf import settings
from django.db import models


class Profile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )
    avatar = models.URLField(blank=True)
    # Live Elo rating (apps.ratings). NULL is read as the start rating (1200).
    rating = models.IntegerField(null=True, default=1200)
    preferred_language = models.CharField(null=True, blank=True)
    # ranked stats; a left battle counts as a loss. db_default: pre-stage-3 code inserts profiles
    # without these columns (deploy window between migrate and the container swap, rollback)
    ranked_games = models.PositiveIntegerField(db_default=0, default=0)
    ranked_wins = models.PositiveIntegerField(db_default=0, default=0)
    ranked_draws = models.PositiveIntegerField(db_default=0, default=0)
    ranked_losses = models.PositiveIntegerField(db_default=0, default=0)
    peak_rating = models.IntegerField(db_default=1200, default=1200)

    class Meta:
        verbose_name = "Profile"
        verbose_name_plural = "Profiles"
        indexes = [models.Index(fields=["-rating", "id"], name="profile_rating_idx")]

    def __str__(self):
        return f"id -- {self.pk}\nuser -- {self.user}"
