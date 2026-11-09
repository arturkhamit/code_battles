from django.urls import path

from apps.ratings import views

urlpatterns = [
    path("leaderboard/", views.LeaderboardView.as_view(), name="leaderboard"),
    path("me/", views.MeView.as_view(), name="me"),
    path("players/<str:username>/", views.PlayerView.as_view(), name="player"),
    path("players/<str:username>/history/", views.HistoryView.as_view(), name="player-history"),
    path("players/<str:username>/matches/", views.MatchesView.as_view(), name="player-matches"),
    path("battles/<int:battle_id>/result/", views.BattleResultView.as_view(), name="battle-result"),
]
