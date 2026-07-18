from rest_framework import serializers

from .models import Service


class ServiceSerializer(serializers.ModelSerializer):
    """Default representation. Never exposes secret_key."""

    # Annotated by the viewset queryset; absent on a just-created instance,
    # where zero is the correct answer anyway.
    log_count = serializers.SerializerMethodField()

    def get_log_count(self, obj) -> int:
        return getattr(obj, "log_count", 0)

    class Meta:
        model = Service
        fields = ["id", "name", "description", "api_key", "created_at", "updated_at", "log_count"]
        read_only_fields = ["id", "api_key", "created_at", "updated_at", "log_count"]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Name cannot be blank.")
        user = self.context["request"].user
        clashes = Service.objects.filter(user=user, name=value)
        if self.instance is not None:
            clashes = clashes.exclude(pk=self.instance.pk)
        if clashes.exists():
            raise serializers.ValidationError("You already have a service with this name.")
        return value


class ServiceWithSecretSerializer(ServiceSerializer):
    """Used only on creation and rotation -- the two moments the secret is shown."""

    secret_key = serializers.CharField(read_only=True)

    class Meta(ServiceSerializer.Meta):
        fields = [*ServiceSerializer.Meta.fields, "secret_key"]
