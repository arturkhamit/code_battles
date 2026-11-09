from django.contrib import admin

from apps.ratings.models import RatingChange


@admin.register(RatingChange)
class RatingChangeAdmin(admin.ModelAdmin):
    """Read-only: a rating is changed by finishing a battle, or taken back with
    `manage.py void_rating <battle_id>`; editing a row here would break the sum."""

    list_display = ("id", "battle_id", "user_id", "place", "outcome", "rating_before", "rating_after", "delta", "scale", "created_at")
    list_filter = ("outcome",)
    search_fields = ("user__username",)
    raw_id_fields = ("battle", "user")
    ordering = ("-id",)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
