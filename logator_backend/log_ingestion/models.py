from django.db import models

from service_registration.models import Service


class Log(models.Model):
    class LogLevelChoices(models.TextChoices):
        DEBUG = "DEBUG", "Debug"
        INFO = "INFO", "Info"
        WARNING = "WARNING", "Warning"
        ERROR = "ERROR", "Error"
        CRITICAL = "CRITICAL", "Critical"

    service = models.ForeignKey(Service, on_delete=models.CASCADE, related_name="logs")
    # Client-supplied, so it can be skewed or out of order. Never use it as a cursor.
    timestamp = models.DateTimeField()
    received_at = models.DateTimeField(auto_now_add=True)
    log_level = models.CharField(max_length=10, choices=LogLevelChoices.choices)
    log_tag = models.CharField(max_length=50, blank=True, default="")
    message = models.TextField()

    class Meta:
        ordering = ["-id"]
        # SQLite uses at most one index per table per query, so each filter
        # combination needs its own composite led by `service`.
        indexes = [
            models.Index(fields=["service", "-id"], name="log_svc_id_desc"),
            models.Index(fields=["service", "-timestamp"], name="log_svc_ts_desc"),
            models.Index(fields=["service", "log_level", "-timestamp"], name="log_svc_lvl_ts"),
            models.Index(fields=["service", "log_tag", "-timestamp"], name="log_svc_tag_ts"),
        ]

    def __str__(self):
        return f"{self.timestamp} - {self.service.name} - {self.log_level}"
