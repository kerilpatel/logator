import pytest
from rest_framework.authtoken.models import Token

from conftest import PASSWORD

pytestmark = pytest.mark.django_db


class TestRegistration:
    def test_returns_a_token_so_the_client_lands_signed_in(self, api_client):
        response = api_client.post(
            "/api/v1/auth/register/",
            {"username": "bob", "email": "bob@example.com", "password": PASSWORD},
            format="json",
        )
        assert response.status_code == 201
        assert response.json()["token"]
        assert response.json()["user"]["username"] == "bob"

    @pytest.mark.parametrize("password", ["a", "12345678", "password"])
    def test_weak_passwords_are_rejected(self, api_client, password):
        """AUTH_PASSWORD_VALIDATORS were configured but never invoked, so
        registration used to accept a single character."""
        response = api_client.post(
            "/api/v1/auth/register/",
            {"username": "bob", "email": "bob@example.com", "password": password},
            format="json",
        )
        assert response.status_code == 400
        assert "password" in response.json()

    def test_duplicate_username_is_rejected(self, api_client, user):
        response = api_client.post(
            "/api/v1/auth/register/",
            {"username": user.username, "email": "new@example.com", "password": PASSWORD},
            format="json",
        )
        assert response.status_code == 400

    def test_duplicate_email_is_rejected(self, api_client, user):
        response = api_client.post(
            "/api/v1/auth/register/",
            {"username": "someone-else", "email": user.email, "password": PASSWORD},
            format="json",
        )
        assert response.status_code == 400

    def test_registration_can_be_disabled(self, api_client, settings):
        """The public deployment turns sign-up off; hiding the form alone
        would leave the endpoint open to anyone with curl."""
        settings.LOGATOR_ALLOW_REGISTRATION = False
        response = api_client.post(
            "/api/v1/auth/register/",
            {"username": "bob", "email": "bob@example.com", "password": PASSWORD},
            format="json",
        )
        assert response.status_code == 403
        from django.contrib.auth import get_user_model

        assert not get_user_model().objects.filter(username="bob").exists()

    def test_password_is_hashed(self, api_client):
        api_client.post(
            "/api/v1/auth/register/",
            {"username": "bob", "email": "bob@example.com", "password": PASSWORD},
            format="json",
        )
        from django.contrib.auth import get_user_model

        stored = get_user_model().objects.get(username="bob").password
        assert stored != PASSWORD
        assert stored.startswith("pbkdf2_")


class TestLogin:
    def test_valid_credentials_return_a_token(self, api_client, user):
        response = api_client.post(
            "/api/v1/auth/login/",
            {"username": user.username, "password": PASSWORD},
            format="json",
        )
        assert response.status_code == 200
        assert response.json()["token"]

    def test_wrong_password_is_401(self, api_client, user):
        response = api_client.post(
            "/api/v1/auth/login/",
            {"username": user.username, "password": "wrong"},
            format="json",
        )
        assert response.status_code == 401

    def test_unknown_user_is_401(self, api_client):
        response = api_client.post(
            "/api/v1/auth/login/", {"username": "ghost", "password": "x"}, format="json"
        )
        assert response.status_code == 401


class TestSession:
    def test_me_returns_the_caller(self, auth_client, user):
        response = auth_client.get("/api/v1/auth/me/")
        assert response.status_code == 200
        assert response.json()["username"] == user.username

    def test_me_requires_authentication(self, api_client):
        assert api_client.get("/api/v1/auth/me/").status_code == 401

    def test_logout_invalidates_the_token(self, auth_client, user):
        """DRF tokens never expire, so without this there was no way to
        invalidate a leaked one."""
        assert auth_client.post("/api/v1/auth/logout/").status_code == 204
        assert not Token.objects.filter(user=user).exists()
        assert auth_client.get("/api/v1/auth/me/").status_code == 401


def test_username_is_not_the_primary_key(user):
    """A varchar PK propagated into every FK and froze usernames forever."""
    assert user.pk != user.username
    assert isinstance(user.pk, int)
