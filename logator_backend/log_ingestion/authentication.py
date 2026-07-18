"""HMAC request signing for service-to-server log ingestion.

Protocol
--------
Three headers accompany every ingest request:

    Api-Key:         the service's UUID
    Timestamp:       UNIX seconds, must be within TIMESTAMP_TOLERANCE of server time
    Hmac-Signature:  hex HMAC-SHA256 of (raw request body bytes + timestamp bytes),
                     keyed with the service's secret key

The signed message is the *exact bytes on the wire*, never a re-serialized form
of them. Canonicalizing by parsing and re-dumping the JSON breaks on any input
whose repr is not stable round-trip -- most commonly non-ASCII text, since
json.dumps escapes to \\uXXXX by default while the client signed raw UTF-8.
Signing the wire bytes makes correctness structural rather than conventional.
"""

import hashlib
import hmac
import time
import uuid

from rest_framework import authentication, exceptions

from service_registration.models import Service

TIMESTAMP_TOLERANCE_SECONDS = 300


def compute_signature(secret_key: str, body: bytes, timestamp: str) -> str:
    """Hex HMAC-SHA256 over the raw body bytes followed by the timestamp."""
    message = body + timestamp.encode("utf-8")
    return hmac.new(secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()


class HMACAuthentication(authentication.BaseAuthentication):
    """Authenticates a Service by API key and request signature.

    Checks run cheapest-first so that malformed or stale requests are rejected
    before the SHA-256 is computed.
    """

    def authenticate(self, request):
        api_key = request.headers.get("Api-Key")
        client_signature = request.headers.get("Hmac-Signature")
        client_timestamp = request.headers.get("Timestamp")

        if not (api_key and client_signature and client_timestamp):
            raise exceptions.AuthenticationFailed("Missing authentication headers")

        try:
            timestamp_value = int(client_timestamp)
        except (TypeError, ValueError):
            raise exceptions.AuthenticationFailed("Malformed Timestamp header") from None

        if abs(int(time.time()) - timestamp_value) > TIMESTAMP_TOLERANCE_SECONDS:
            raise exceptions.AuthenticationFailed("Timestamp outside the accepted window")

        # UUIDField.to_python raises on malformed input, and that exception is
        # not a DoesNotExist -- validate first so a junk key is a 403, not a 500.
        try:
            uuid.UUID(str(api_key))
        except (TypeError, ValueError):
            raise exceptions.AuthenticationFailed("Invalid API key") from None

        try:
            service = Service.objects.select_related("user").get(api_key=api_key)
        except Service.DoesNotExist:
            raise exceptions.AuthenticationFailed("Invalid API key") from None

        expected = compute_signature(service.secret_key, request.body, client_timestamp)
        if not hmac.compare_digest(expected, client_signature):
            raise exceptions.AuthenticationFailed("Invalid HMAC signature")

        # request.auth becomes the Service, so views never re-query for it.
        return (service.user, service)

    def authenticate_header(self, request):
        return "Api-Key"
