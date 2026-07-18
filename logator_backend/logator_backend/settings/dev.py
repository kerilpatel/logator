"""Development settings: browsable API, django-extensions, relaxed static storage."""

from .base import *  # noqa: F403
from .base import REST_FRAMEWORK

DEBUG = True

INSTALLED_APPS = [*INSTALLED_APPS, "django_extensions"]  # noqa: F405

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
        "rest_framework.renderers.BrowsableAPIRenderer",
    ],
}

# ManifestStaticFilesStorage requires collectstatic to have run; not worth it in dev.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
