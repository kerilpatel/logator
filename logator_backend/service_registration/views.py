from django.db.models import Count
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Service
from .serializers import ServiceSerializer, ServiceWithSecretSerializer


class ServiceViewSet(viewsets.ModelViewSet):
    """CRUD for the caller's own services.

    Scoping lives in get_queryset, so every action inherits it and another
    user's service is a 404 rather than a 403 -- a 403 would confirm the row
    exists and leak the ID space.
    """

    serializer_class = ServiceSerializer
    permission_classes = [IsAuthenticated]
    throttle_scope = "read"
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return (
            Service.objects.filter(user=self.request.user)
            .annotate(log_count=Count("logs"))
            .order_by("-created_at")
        )

    @extend_schema(responses={201: ServiceWithSecretSerializer})
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        service = serializer.save(user=request.user)
        # The only response that ever carries secret_key, besides rotation.
        return Response(
            ServiceWithSecretSerializer(service).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(request=None, responses={200: ServiceWithSecretSerializer})
    @action(detail=True, methods=["post"], url_path="rotate-secret")
    def rotate_secret(self, request, pk=None):
        service = self.get_object()
        service.rotate_secret_key()
        return Response(ServiceWithSecretSerializer(service).data)
