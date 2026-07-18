import json

import pytest
from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from log_ingestion.authentication import compute_signature
from service_registration.models import Service

PASSWORD = "a-perfectly-fine-password-2026"


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user(
        username="alice", email="alice@example.com", password=PASSWORD
    )


@pytest.fixture
def other_user(db):
    return get_user_model().objects.create_user(
        username="mallory", email="mallory@example.com", password=PASSWORD
    )


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def auth_client(user):
    client = APIClient()
    token, _ = Token.objects.get_or_create(user=user)
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    return client


@pytest.fixture
def other_client(other_user):
    client = APIClient()
    token, _ = Token.objects.get_or_create(user=other_user)
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
    return client


@pytest.fixture
def service(user):
    return Service.objects.create(user=user, name="checkout-api", description="payments")


@pytest.fixture
def signed_post(api_client):
    """POST a signed ingest request, signing the exact bytes transmitted."""

    def _post(service_obj, payload, *, path="/api/v1/ingest/", timestamp=None, secret=None):
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        stamp = timestamp if timestamp is not None else str(int(__import__("time").time()))
        signature = compute_signature(secret or service_obj.secret_key, body, stamp)
        return api_client.post(
            path,
            data=body,
            content_type="application/json",
            HTTP_API_KEY=str(service_obj.api_key),
            HTTP_TIMESTAMP=stamp,
            HTTP_HMAC_SIGNATURE=signature,
        )

    return _post
