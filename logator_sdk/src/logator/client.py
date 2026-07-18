"""Synchronous client for the Logator ingest API.

Uses urllib from the standard library so the package has no install-time
dependencies.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from datetime import datetime, timezone

from .exceptions import (
    LogatorAuthError,
    LogatorError,
    LogatorTransportError,
    LogatorValidationError,
)
from .signing import serialize_payload, signed_headers

__all__ = ["LogatorClient"]

LEVELS = ("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL")
MAX_BATCH_SIZE = 500


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class LogatorClient:
    """Sends signed log entries to a Logator server.

    >>> client = LogatorClient("http://localhost:8000", api_key, secret_key)
    >>> client.info("service started", tag="startup")
    """

    def __init__(
        self,
        base_url: str,
        api_key: str,
        secret_key: str,
        *,
        timeout: float = 5.0,
    ):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.secret_key = secret_key
        self.timeout = timeout

    # -- public API ---------------------------------------------------------

    def log(
        self,
        level: str,
        message: str,
        *,
        tag: str = "",
        timestamp: str | datetime | None = None,
    ) -> dict:
        """Send a single entry. Returns the created log."""
        return self._post("/api/v1/ingest/", self._entry(level, message, tag, timestamp))

    def log_batch(self, entries: list[dict]) -> dict:
        """Send up to MAX_BATCH_SIZE entries in one request.

        Each entry accepts the same keys as `log`. Batching is one database
        write-lock acquisition instead of N, which matters on the server.
        """
        if not entries:
            return {"ingested": 0}
        if len(entries) > MAX_BATCH_SIZE:
            raise LogatorValidationError(
                f"Batch of {len(entries)} exceeds the {MAX_BATCH_SIZE} entry limit"
            )
        payload = {
            "logs": [
                self._entry(
                    entry["level"],
                    entry["message"],
                    entry.get("tag", ""),
                    entry.get("timestamp"),
                )
                for entry in entries
            ]
        }
        return self._post("/api/v1/ingest/batch/", payload)

    def debug(self, message: str, **kwargs) -> dict:
        return self.log("DEBUG", message, **kwargs)

    def info(self, message: str, **kwargs) -> dict:
        return self.log("INFO", message, **kwargs)

    def warning(self, message: str, **kwargs) -> dict:
        return self.log("WARNING", message, **kwargs)

    def error(self, message: str, **kwargs) -> dict:
        return self.log("ERROR", message, **kwargs)

    def critical(self, message: str, **kwargs) -> dict:
        return self.log("CRITICAL", message, **kwargs)

    # -- internals ----------------------------------------------------------

    def _entry(
        self,
        level: str,
        message: str,
        tag: str,
        timestamp: str | datetime | None,
    ) -> dict:
        normalized = level.upper()
        if normalized not in LEVELS:
            raise LogatorValidationError(
                f"'{level}' is not a valid level. Expected one of: {', '.join(LEVELS)}."
            )
        if isinstance(timestamp, datetime):
            stamp = timestamp.astimezone(timezone.utc).isoformat()
        else:
            stamp = timestamp or _now_iso()
        return {
            "timestamp": stamp,
            "log_level": normalized,
            "log_tag": tag or "",
            "message": message,
        }

    def _post(self, path: str, payload: dict) -> dict:
        # Serialize once: these exact bytes are both signed and transmitted.
        body = serialize_payload(payload)
        headers = signed_headers(self.api_key, self.secret_key, body)
        request = urllib.request.Request(
            f"{self.base_url}{path}", data=body, headers=headers, method="POST"
        )

        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                return json.loads(response.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as exc:
            raise self._translate(exc) from None
        except urllib.error.URLError as exc:
            raise LogatorTransportError(f"Could not reach {self.base_url}: {exc.reason}") from None

    def _translate(self, exc: urllib.error.HTTPError) -> LogatorError:
        try:
            detail = json.loads(exc.read().decode("utf-8"))
        except (ValueError, OSError):
            detail = {}

        if exc.code in (401, 403):
            message = detail.get("detail", "Authentication failed")
            return LogatorAuthError(
                f"{message}. Check the API key and secret, and that the system "
                f"clock is within 5 minutes of the server."
            )
        if exc.code == 400:
            return LogatorValidationError("The server rejected the payload", detail)
        return LogatorError(f"Unexpected response {exc.code}: {detail or exc.reason}")
