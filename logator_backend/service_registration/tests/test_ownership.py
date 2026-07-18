"""Ownership scoping.

Cross-tenant access must be 404, not 403: a 403 confirms the row exists and
leaks the id space.
"""

import pytest

from service_registration.models import Service

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    "method,suffix",
    [
        ("get", ""),
        ("patch", ""),
        ("delete", ""),
        ("get", "logs/"),
        ("get", "logs/tail/"),
        ("get", "stats/"),
        ("post", "rotate-secret/"),
    ],
)
def test_another_users_service_is_404(other_client, service, method, suffix):
    url = f"/api/v1/services/{service.id}/{suffix}"
    response = getattr(other_client, method)(url)
    assert response.status_code == 404


def test_list_excludes_other_users_services(other_client, service):
    response = other_client.get("/api/v1/services/")
    assert response.status_code == 200
    assert response.json()["count"] == 0


def test_owner_can_read_their_service(auth_client, service):
    response = auth_client.get(f"/api/v1/services/{service.id}/")
    assert response.status_code == 200
    assert response.json()["name"] == service.name


def test_unauthenticated_access_is_401(api_client, service):
    assert api_client.get("/api/v1/services/").status_code == 401
    assert api_client.get(f"/api/v1/services/{service.id}/logs/").status_code == 401


def test_missing_service_is_404(auth_client):
    assert auth_client.get("/api/v1/services/999999/logs/").status_code == 404


class TestServiceLifecycle:
    def test_create_returns_the_secret_once(self, auth_client):
        response = auth_client.post(
            "/api/v1/services/", {"name": "api", "description": "d"}, format="json"
        )
        assert response.status_code == 201
        assert "secret_key" in response.json()

    def test_secret_is_never_returned_by_reads(self, auth_client, service):
        detail = auth_client.get(f"/api/v1/services/{service.id}/")
        listing = auth_client.get("/api/v1/services/")

        assert "secret_key" not in detail.json()
        assert all("secret_key" not in row for row in listing.json()["results"])

    def test_two_services_have_different_secrets(self, user):
        """Regression: a non-callable default froze one secret into the schema,
        so every service in the system shared it."""
        first = Service.objects.create(user=user, name="one")
        second = Service.objects.create(user=user, name="two")

        assert first.secret_key != second.secret_key
        assert len(first.secret_key) == 64

    def test_duplicate_name_per_user_is_rejected(self, auth_client, service):
        response = auth_client.post(
            "/api/v1/services/", {"name": service.name, "description": ""}, format="json"
        )
        assert response.status_code == 400

    def test_same_name_across_users_is_allowed(self, other_client, service):
        response = other_client.post(
            "/api/v1/services/", {"name": service.name, "description": ""}, format="json"
        )
        assert response.status_code == 201

    def test_rename(self, auth_client, service):
        response = auth_client.patch(
            f"/api/v1/services/{service.id}/", {"name": "renamed"}, format="json"
        )
        assert response.status_code == 200
        service.refresh_from_db()
        assert service.name == "renamed"

    def test_rotation_changes_the_secret(self, auth_client, service):
        original = service.secret_key
        response = auth_client.post(f"/api/v1/services/{service.id}/rotate-secret/")

        assert response.status_code == 200
        service.refresh_from_db()
        assert service.secret_key != original
        assert response.json()["secret_key"] == service.secret_key

    def test_delete_cascades_to_logs(self, auth_client, service):
        from log_ingestion.models import Log

        Log.objects.create(
            service=service, timestamp="2026-01-01T00:00:00Z", log_level="INFO", message="x"
        )
        response = auth_client.delete(f"/api/v1/services/{service.id}/")

        assert response.status_code == 204
        assert Log.objects.count() == 0
