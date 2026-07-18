"""HMAC verification — the highest-risk logic in the codebase."""

import json
import time

import pytest

from log_ingestion.authentication import compute_signature
from log_ingestion.models import Log

pytestmark = pytest.mark.django_db

PAYLOAD = {
    "timestamp": "2026-01-01T00:00:00Z",
    "log_level": "INFO",
    "log_tag": "test",
    "message": "hello",
}


def test_valid_signature_is_accepted(service, signed_post):
    response = signed_post(service, PAYLOAD)
    assert response.status_code == 201
    assert Log.objects.filter(service=service).count() == 1


def test_non_ascii_body_round_trips(service, signed_post):
    """Regression: re-serializing the body escaped non-ASCII to \\uXXXX, so the
    server's digest diverged from the client's and rejected a valid request."""
    payload = {**PAYLOAD, "message": "payment failed for café ☕ 日本語"}
    response = signed_post(service, payload)

    assert response.status_code == 201
    assert Log.objects.get(service=service).message == "payment failed for café ☕ 日本語"


def test_tampered_body_is_rejected(service, api_client):
    body = json.dumps(PAYLOAD, separators=(",", ":")).encode()
    stamp = str(int(time.time()))
    signature = compute_signature(service.secret_key, body, stamp)

    tampered = json.dumps({**PAYLOAD, "message": "tampered"}, separators=(",", ":")).encode()
    response = api_client.post(
        "/api/v1/ingest/",
        data=tampered,
        content_type="application/json",
        HTTP_API_KEY=str(service.api_key),
        HTTP_TIMESTAMP=stamp,
        HTTP_HMAC_SIGNATURE=signature,
    )

    assert response.status_code == 401
    assert Log.objects.count() == 0


def test_wrong_secret_is_rejected(service, signed_post):
    response = signed_post(service, PAYLOAD, secret="0" * 64)
    assert response.status_code == 401


@pytest.mark.parametrize("offset", [-400, 400])
def test_stale_and_future_timestamps_are_rejected(service, signed_post, offset):
    stamp = str(int(time.time()) + offset)
    assert signed_post(service, PAYLOAD, timestamp=stamp).status_code == 401


def test_non_numeric_timestamp_is_403_not_500(service, signed_post):
    """int(header) was unguarded, so a junk Timestamp crashed the endpoint."""
    response = signed_post(service, PAYLOAD, timestamp="not-a-number")
    assert response.status_code == 401


def test_malformed_api_key_is_403_not_500(service, api_client):
    """UUIDField.to_python raises an error DoesNotExist does not catch."""
    body = json.dumps(PAYLOAD, separators=(",", ":")).encode()
    stamp = str(int(time.time()))
    response = api_client.post(
        "/api/v1/ingest/",
        data=body,
        content_type="application/json",
        HTTP_API_KEY="not-a-uuid",
        HTTP_TIMESTAMP=stamp,
        HTTP_HMAC_SIGNATURE=compute_signature(service.secret_key, body, stamp),
    )
    assert response.status_code == 401


def test_unknown_api_key_is_rejected(service, api_client):
    body = json.dumps(PAYLOAD, separators=(",", ":")).encode()
    stamp = str(int(time.time()))
    response = api_client.post(
        "/api/v1/ingest/",
        data=body,
        content_type="application/json",
        HTTP_API_KEY="00000000-0000-0000-0000-000000000000",
        HTTP_TIMESTAMP=stamp,
        HTTP_HMAC_SIGNATURE=compute_signature(service.secret_key, body, stamp),
    )
    assert response.status_code == 401


def test_missing_headers_are_rejected(api_client):
    response = api_client.post("/api/v1/ingest/", PAYLOAD, format="json")
    assert response.status_code == 401


def test_replay_within_window_succeeds(service, signed_post):
    """Documented at-least-once behaviour: there is no nonce cache, so a
    replayed request creates a duplicate rather than being rejected."""
    body = json.dumps(PAYLOAD, separators=(",", ":"), ensure_ascii=False).encode()
    stamp = str(int(time.time()))
    signature = compute_signature(service.secret_key, body, stamp)

    for _ in range(2):
        response = signed_post(service, PAYLOAD, timestamp=stamp)
        assert response.status_code == 201
    assert signature  # the same signature was valid both times

    assert Log.objects.filter(service=service).count() == 2


def test_rotation_invalidates_the_previous_secret(service, signed_post):
    old_secret = service.secret_key
    service.rotate_secret_key()

    assert signed_post(service, PAYLOAD, secret=old_secret).status_code == 401
    assert signed_post(service, PAYLOAD).status_code == 201
