"""Production settings: HTTPS enforcement and secure cookies."""

from .base import *  # noqa: F403
from .base import MIDDLEWARE, env

DEBUG = False

# Only in prod: in dev the staticfiles app serves assets and there is no
# collected staticfiles/ directory for WhiteNoise to find.
MIDDLEWARE = [
    *MIDDLEWARE[:2],
    "whitenoise.middleware.WhiteNoiseMiddleware",
    *MIDDLEWARE[2:],
]

# Defaults on. Set DJANGO_SECURE_SSL_REDIRECT=False only to smoke-test the
# production image locally over plain HTTP, where there is no TLS-terminating
# proxy to set X-Forwarded-Proto and every request would otherwise 301.
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
# Container Apps terminates TLS at the ingress and forwards the original scheme.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# Health probes reach the container directly over HTTP, so without this exemption
# they receive a 301 and the revision never becomes ready.
SECURE_REDIRECT_EXEMPT = [r"^healthz$"]
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {"format": "{levelname} {asctime} {name} {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "verbose"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
}
