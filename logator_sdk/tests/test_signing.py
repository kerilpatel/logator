"""The SDK's signature must reproduce exactly what the server computes."""

import hashlib
import hmac
import json

import pytest

from logator import LogatorValidationError, compute_signature, serialize_payload
from logator.client import LogatorClient

SECRET = "a" * 64


def reference_signature(secret: str, body: bytes, timestamp: str) -> str:
    """Independent implementation, written from the protocol description."""
    return hmac.new(secret.encode(), body + timestamp.encode(), hashlib.sha256).hexdigest()


def test_signature_matches_an_independent_implementation():
    body = b'{"message":"hello"}'
    assert compute_signature(SECRET, body, "1700000000") == reference_signature(
        SECRET, body, "1700000000"
    )


def test_signature_covers_the_body():
    a = compute_signature(SECRET, b'{"message":"a"}', "1700000000")
    b = compute_signature(SECRET, b'{"message":"b"}', "1700000000")
    assert a != b


def test_signature_covers_the_timestamp():
    body = b'{"message":"same"}'
    assert compute_signature(SECRET, body, "1700000000") != compute_signature(
        SECRET, body, "1700000001"
    )


def test_signature_covers_the_secret():
    body = b'{"message":"same"}'
    assert compute_signature(SECRET, body, "1") != compute_signature("b" * 64, body, "1")


class TestSerialization:
    def test_non_ascii_stays_literal_utf8(self):
        """The core canonicalization guarantee. json.dumps escapes to \\uXXXX by
        default, which is what made the server and client disagree."""
        body = serialize_payload({"message": "café ☕"})

        assert "café ☕".encode() in body
        assert b"\\u" not in body

    def test_no_incidental_whitespace(self):
        assert serialize_payload({"a": 1, "b": 2}) == b'{"a":1,"b":2}'

    def test_round_trips(self):
        payload = {"message": "日本語", "level": "INFO", "n": 42}
        assert json.loads(serialize_payload(payload).decode()) == payload


class TestClientValidation:
    @pytest.fixture
    def client(self):
        return LogatorClient("http://localhost:8000", "key", SECRET)

    def test_invalid_level_is_rejected_before_any_request(self, client):
        with pytest.raises(LogatorValidationError, match="not a valid level"):
            client.log("TRACE", "message")

    def test_level_is_normalized(self, client):
        assert client._entry("warning", "m", "", None)["log_level"] == "WARNING"

    def test_tag_defaults_to_blank(self, client):
        assert client._entry("INFO", "m", "", None)["log_tag"] == ""

    def test_timestamp_defaults_to_now(self, client):
        assert client._entry("INFO", "m", "", None)["timestamp"]

    def test_oversized_batch_is_rejected(self, client):
        with pytest.raises(LogatorValidationError, match="exceeds"):
            client.log_batch([{"level": "INFO", "message": "x"}] * 501)

    def test_empty_batch_short_circuits(self, client):
        assert client.log_batch([]) == {"ingested": 0}
