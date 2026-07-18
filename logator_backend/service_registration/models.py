import secrets
import uuid

from django.conf import settings
from django.db import models


def generate_secret_key() -> str:
    """Fresh 64-char hex secret.

    Must stay a callable passed by reference. Calling it inline as a field
    default freezes one value into the migration, giving every service the
    same secret.
    """
    return secrets.token_hex(32)


class Service(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="services",
    )
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, editable=False)
    updated_at = models.DateTimeField(auto_now=True)
    api_key = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    # HMAC needs the plaintext key server-side, so this cannot be hashed at rest.
    # It is surfaced only on creation and on explicit rotation.
    secret_key = models.CharField(max_length=128, default=generate_secret_key, editable=False)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "name"], name="uniq_service_name_per_user"),
        ]

    def __str__(self):
        return self.name

    def rotate_secret_key(self) -> str:
        self.secret_key = generate_secret_key()
        self.save(update_fields=["secret_key", "updated_at"])
        return self.secret_key
