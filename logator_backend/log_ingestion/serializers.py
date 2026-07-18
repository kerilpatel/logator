from rest_framework import serializers

from .models import Log

MAX_BATCH_SIZE = 500


class LogSerializer(serializers.ModelSerializer):
    """Read serializer for the dashboard."""

    class Meta:
        model = Log
        fields = ["id", "timestamp", "received_at", "log_level", "log_tag", "message"]
        read_only_fields = fields


class LogIngestSerializer(serializers.ModelSerializer):
    """Write serializer for the ingest endpoint.

    `service` is deliberately absent: it is derived from the authenticated API
    key, never from the payload. Accepting it would let any valid key write logs
    into another user's service.
    """

    log_tag = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    # Plain CharField rather than the model's ChoiceField: ChoiceField validates
    # during to_internal_value, which runs before validate_log_level and would
    # reject lowercase input before it could be normalized.
    log_level = serializers.CharField(max_length=10)

    class Meta:
        model = Log
        fields = ["timestamp", "log_level", "log_tag", "message"]

    def validate_log_level(self, value):
        """Normalize case here rather than in Model.save(), which bulk_create skips."""
        normalized = value.upper()
        valid = Log.LogLevelChoices.values
        if normalized not in valid:
            raise serializers.ValidationError(
                f"'{value}' is not a valid log level. Expected one of: {', '.join(valid)}."
            )
        return normalized


class LogBatchIngestSerializer(serializers.Serializer):
    logs = LogIngestSerializer(many=True, allow_empty=False, max_length=MAX_BATCH_SIZE)
