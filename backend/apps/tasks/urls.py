from django.urls import path

from apps.tasks.views import TaskDetailView, TaskFacetsView, TaskInfoView, TaskListView

urlpatterns = [
    path("facets/", TaskFacetsView.as_view(), name="task-facets"),
    path("<int:task_id>/", TaskDetailView.as_view(), name="task-detail"),
    path("<int:task_id>/info/", TaskInfoView.as_view(), name="task-info"),
    path("", TaskListView.as_view(), name="task-list"),
]
