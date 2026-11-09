from django.urls import path

from apps.matchmaking.views import QueueView

urlpatterns = [
    path("queue/", QueueView.as_view(), name="queue"),
]
