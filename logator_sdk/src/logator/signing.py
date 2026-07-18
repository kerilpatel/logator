"""HMAC request signing.

Deliberately dependency-free and tiny so the protocol can be reimplemented in
any language from this file plus the README.

The signed message is the exact request body bytes followed by the timestamp
bytes. Callers must sign the same bytes they transmit -- never re-serialize
between signing and sending, or any value whose JSON repr is not stable
round-trip (non-ASCII text especially) will produce a signature the server
cannot reproduce.
"""

import hashlib
import hmac
import json
import time

__all__ = ["compute_signature", "serialize_payload", "signed_headers"]


def compute_signature(secret_key: str, body: bytes, timestamp: str) -> str:
    """Hex HMAC-SHA256 over body bytes followed by the timestamp."""
    message = body + timestamp.encode("utf-8")
    return hmac.new(secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()


def serialize_payload(payload: dict | list) -> bytes:
    """Serialize once, to the bytes that will be both signed and sent.

    ensure_ascii=False keeps non-ASCII characters as literal UTF-8 rather than
    \\uXXXX escapes. Either form is valid JSON; what matters is that exactly
    these bytes go on the wire.
    """
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def signed_headers(api_key: str, secret_key: str, body: bytes) -> dict[str, str]:
    """Build the three headers the ingest endpoint requires."""
    timestamp = str(int(time.time()))
    return {
        "Content-Type": "application/json",
        "Api-Key": api_key,
        "Timestamp": timestamp,
        "Hmac-Signature": compute_signature(secret_key, body, timestamp),
    }
