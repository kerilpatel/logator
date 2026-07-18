"""Python client for Logator, a log aggregation service."""

from .client import LogatorClient
from .exceptions import (
    LogatorAuthError,
    LogatorError,
    LogatorTransportError,
    LogatorValidationError,
)
from .handler import LogatorHandler
from .signing import compute_signature, serialize_payload, signed_headers

__version__ = "0.1.0"

__all__ = [
    "LogatorAuthError",
    "LogatorClient",
    "LogatorError",
    "LogatorHandler",
    "LogatorTransportError",
    "LogatorValidationError",
    "compute_signature",
    "serialize_payload",
    "signed_headers",
]
