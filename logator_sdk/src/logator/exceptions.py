class LogatorError(Exception):
    """Base class for every error raised by this package."""


class LogatorAuthError(LogatorError):
    """API key, signature, or timestamp was rejected (HTTP 401/403).

    Usually a wrong secret, a rotated key, or a clock more than five minutes
    out of step with the server.
    """


class LogatorValidationError(LogatorError):
    """The server rejected the payload (HTTP 400)."""

    def __init__(self, message: str, errors: dict | None = None):
        super().__init__(message)
        self.errors = errors or {}


class LogatorTransportError(LogatorError):
    """The request never completed: connection refused, timeout, DNS."""
