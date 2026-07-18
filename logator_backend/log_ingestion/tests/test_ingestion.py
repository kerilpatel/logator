"""Ingestion validation. Every case here was a 500 before the DRF rewrite."""

import json
import time

import pytest

from log_ingestion.authentication import compute_signature
from log_ingestion.models import Log

pytestmark = pytest.mark.django_db

BASE = {
    "timestamp": "2026-01-01T00:00:00Z",
    "log_level": "INFO",
    "log_tag": "test",
    "message": "hello",
}


def test_missing_log_tag_defaults_to_blank(service, signed_post):
    """log_tag is blank=True on the model but was an unguarded dict lookup."""
    payload = {k: v for k, v in BASE.items() if k != "log_tag"}
    response = signed_post(service, payload)

    assert response.status_code == 201
    assert Log.objects.get(service=service).log_tag == ""


def test_missing_message_is_400(service, signed_post):
    payload = {k: v for k, v in BASE.items() if k != "message"}
    response = signed_post(service, payload)

    assert response.status_code == 400
    assert "message" in response.json()


def test_invalid_log_level_is_400(service, signed_post):
    response = signed_post(service, {**BASE, "log_level": "TRACE"})

    assert response.status_code == 400
    assert "log_level" in response.json()
    assert Log.objects.count() == 0


def test_lowercase_level_is_normalized(service, signed_post):
    assert signed_post(service, {**BASE, "log_level": "error"}).status_code == 201
    assert Log.objects.get(service=service).log_level == "ERROR"


def test_malformed_json_is_400_not_500(service, api_client):
    body = b"{bad json"
    stamp = str(int(time.time()))
    response = api_client.post(
        "/api/v1/ingest/",
        data=body,
        content_type="application/json",
        HTTP_API_KEY=str(service.api_key),
        HTTP_TIMESTAMP=stamp,
        HTTP_HMAC_SIGNATURE=compute_signature(service.secret_key, body, stamp),
    )
    assert response.status_code == 400


def test_get_on_ingest_is_not_allowed(service, api_client):
    """The plain view had no method check, so a signed GET would ingest."""
    body = b""
    stamp = str(int(time.time()))
    response = api_client.get(
        "/api/v1/ingest/",
        HTTP_API_KEY=str(service.api_key),
        HTTP_TIMESTAMP=stamp,
        HTTP_HMAC_SIGNATURE=compute_signature(service.secret_key, body, stamp),
    )
    assert response.status_code == 405


def test_payload_cannot_choose_its_own_service(service, other_user, signed_post):
    """`service` is not a writable field: a valid key must not be able to write
    into someone else's service by naming its id."""
    from service_registration.models import Service

    victim = Service.objects.create(user=other_user, name="victim")
    response = signed_post(service, {**BASE, "service": victim.id})

    assert response.status_code == 201
    assert Log.objects.filter(service=victim).count() == 0
    assert Log.objects.filter(service=service).count() == 1


class TestBatchIngest:
    def test_batch_creates_all_entries(self, service, signed_post):
        payload = {"logs": [{**BASE, "message": f"entry {i}"} for i in range(25)]}
        response = signed_post(service, payload, path="/api/v1/ingest/batch/")

        assert response.status_code == 201
        assert response.json() == {"ingested": 25}
        assert Log.objects.filter(service=service).count() == 25

    def test_batch_normalizes_levels(self, service, signed_post):
        """bulk_create skips Model.save(), so normalization must live in the
        serializer or batches would silently store mixed case."""
        payload = {"logs": [{**BASE, "log_level": "warning"}]}
        response = signed_post(service, payload, path="/api/v1/ingest/batch/")

        assert response.status_code == 201
        assert Log.objects.get(service=service).log_level == "WARNING"

    def test_batch_over_the_cap_is_rejected(self, service, signed_post):
        payload = {"logs": [BASE] * 501}
        response = signed_post(service, payload, path="/api/v1/ingest/batch/")

        assert response.status_code == 400
        assert Log.objects.count() == 0

    def test_empty_batch_is_rejected(self, service, signed_post):
        response = signed_post(service, {"logs": []}, path="/api/v1/ingest/batch/")
        assert response.status_code == 400

    def test_one_invalid_entry_rejects_the_whole_batch(self, service, signed_post):
        payload = {"logs": [BASE, {**BASE, "log_level": "NOPE"}]}
        response = signed_post(service, payload, path="/api/v1/ingest/batch/")

        assert response.status_code == 400
        assert Log.objects.count() == 0


def test_ingest_response_shape(service, signed_post):
    response = signed_post(service, BASE)
    body = json.loads(response.content)

    assert set(body) == {"id", "timestamp", "received_at", "log_level", "log_tag", "message"}
