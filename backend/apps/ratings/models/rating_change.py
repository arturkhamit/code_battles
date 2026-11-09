from django.conf import settings
from django.db import models


class RatingChange(models.Model):
    """One player's rating change in one rated battle. The unique constraint makes a repeated
    calculation harmless."""

    class Outcome(models.TextChoices):
        WIN = "win"
        LOSS = "loss"
        DRAW = "draw"
        LEFT = "left"

    battle = models.ForeignKey(
        "battles.Battle", on_delete=models.CASCADE, related_name="rating_changes"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="rating_changes"
    )
    place = models.PositiveSmallIntegerField()  # 1 = winner; equal places = a draw
    outcome = models.CharField(max_length=16, choices=Outcome.choices)
    rating_before = models.IntegerField()
    rating_after = models.IntegerField()
    delta = models.IntegerField()  # rating_after - rating_before (after floor and rounding)
    k_factor = models.PositiveSmallIntegerField()
    scale = models.FloatField(default=1.0)  # draw x0.5, anti-farm
    games_before = models.PositiveIntegerField()  # to show "provisional" in the history
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["battle", "user"], name="uniq_ratingchange_battle_user")
        ]
        indexes = [
            models.Index(fields=["user", "-created_at"], name="ratingchange_user_time_idx"),
            models.Index(fields=["created_at"], name="ratingchange_created_idx"),
        ]

    def __str__(self):
        return f"battle {self.battle_id} user {self.user_id}: {self.delta:+d}"
