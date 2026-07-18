from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter

from common.views import health
from log_ingestion.views import (
    LogBatchIngestAPIView,
    LogIngestAPIView,
    LogListAPIView,
    LogStatsAPIView,
    LogTailAPIView,
)
from service_registration.views import ServiceViewSet

router = DefaultRouter()
router.register(r"services", ServiceViewSet, basename="service")

api_v1 = [
    path("auth/", include("authentication.urls")),
    path("services/<int:service_id>/logs/", LogListAPIView.as_view(), name="log-list"),
    path("services/<int:service_id>/logs/tail/", LogTailAPIView.as_view(), name="log-tail"),
    path("services/<int:service_id>/stats/", LogStatsAPIView.as_view(), name="log-stats"),
    path("ingest/", LogIngestAPIView.as_view(), name="log-ingest"),
    path("ingest/batch/", LogBatchIngestAPIView.as_view(), name="log-ingest-batch"),
    path("", include(router.urls)),
]

urlpatterns = [
    path("healthz", health, name="health"),
    path("admin/", admin.site.urls),
    path("api/v1/", include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
