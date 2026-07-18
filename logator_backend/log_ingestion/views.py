from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from service_registration.models import Service

from .authentication import HMACAuthentication
from .filters import LogFilter
from .models import Log
from .serializers import (
    MAX_BATCH_SIZE,
    LogBatchIngestSerializer,
    LogIngestSerializer,
    LogSerializer,
)
from .stats import DEFAULT_RANGE, RANGES, build_stats

TAIL_DEFAULT_LIMIT = 200
TAIL_MAX_LIMIT = 500


def _owned_service(request, service_id) -> Service:
    """404, never 403 -- a 403 would confirm the service exists."""
    return get_object_or_404(Service, id=service_id, user=request.user)


class LogIngestAPIView(APIView):
    """Single-log ingest, authenticated by API key + HMAC signature."""

    authentication_classes = [HMACAuthentication]
    permission_classes = [AllowAny]  # HMACAuthentication is the gate
    throttle_scope = "ingest"
    serializer_class = LogIngestSerializer

    @extend_schema(request=LogIngestSerializer, responses={201: LogSerializer})
    def post(self, request):
        serializer = LogIngestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # request.auth is the Service, set by HMACAuthentication. Never the payload.
        log = serializer.save(service=request.auth)
        return Response(LogSerializer(log).data, status=status.HTTP_201_CREATED)


class LogBatchIngestAPIView(APIView):
    """Batch ingest. One write-lock acquisition instead of N, which matters on SQLite."""

    authentication_classes = [HMACAuthentication]
    permission_classes = [AllowAny]
    throttle_scope = "ingest"
    serializer_class = LogBatchIngestSerializer

    @extend_schema(
        request=LogBatchIngestSerializer,
        responses={201: {"type": "object", "properties": {"ingested": {"type": "integer"}}}},
    )
    def post(self, request):
        serializer = LogBatchIngestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        service = request.auth
        entries = serializer.validated_data["logs"]
        logs = [Log(service=service, **entry) for entry in entries]
        with transaction.atomic():
            Log.objects.bulk_create(logs)
        return Response({"ingested": len(logs)}, status=status.HTTP_201_CREATED)


class LogListAPIView(ListAPIView):
    """Paginated, filterable log list for one service."""

    serializer_class = LogSerializer
    permission_classes = [IsAuthenticated]
    filterset_class = LogFilter
    throttle_scope = "read"

    def get_queryset(self):
        service = _owned_service(self.request, self.kwargs["service_id"])
        return Log.objects.filter(service=service)


class LogTailAPIView(APIView):
    """Incremental fetch for live tail.

    Cursors on `id`, not `timestamp`: timestamp is client-supplied and can be
    skewed or out of order, so a clock-drifted client's logs would be skipped
    forever by a time watermark. `id` is server-assigned and monotonic.
    """

    permission_classes = [IsAuthenticated]
    throttle_scope = "read"
    serializer_class = LogSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("after_id", int, description="Return logs with a higher id"),
            OpenApiParameter("limit", int, description=f"Max rows (<= {TAIL_MAX_LIMIT})"),
        ],
        responses={200: LogSerializer(many=True)},
    )
    def get(self, request, service_id):
        service = _owned_service(request, service_id)

        try:
            after_id = int(request.query_params.get("after_id", 0))
        except ValueError:
            return Response(
                {"detail": "after_id must be an integer"}, status=status.HTTP_400_BAD_REQUEST
            )
        try:
            limit = int(request.query_params.get("limit", TAIL_DEFAULT_LIMIT))
        except ValueError:
            limit = TAIL_DEFAULT_LIMIT
        limit = max(1, min(limit, TAIL_MAX_LIMIT))

        if after_id > 0:
            logs = list(
                Log.objects.filter(service=service, id__gt=after_id).order_by("id")[:limit]
            )
        else:
            # Cold start: newest N, re-sorted ascending so the client appends uniformly.
            logs = list(Log.objects.filter(service=service).order_by("-id")[:limit])[::-1]

        return Response(
            {
                "results": LogSerializer(logs, many=True).data,
                "last_id": logs[-1].id if logs else after_id,
            }
        )


class LogStatsAPIView(APIView):
    """Aggregations for the overview charts, in one round trip."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "read"

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "range", str, description=f"One of: {', '.join(RANGES)}", default=DEFAULT_RANGE
            )
        ],
        responses={200: dict},
    )
    def get(self, request, service_id):
        service = _owned_service(request, service_id)
        range_key = request.query_params.get("range", DEFAULT_RANGE)
        return Response(build_stats(service, range_key))


__all__ = [
    "MAX_BATCH_SIZE",
    "LogBatchIngestAPIView",
    "LogIngestAPIView",
    "LogListAPIView",
    "LogStatsAPIView",
    "LogTailAPIView",
]
