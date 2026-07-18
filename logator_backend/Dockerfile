# Backend only. The dashboard is built separately and hosted on Static Web Apps,
# so this image serves the API plus the Django admin, DRF, and Swagger assets.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DJANGO_SETTINGS_MODULE=logator_backend.settings.prod \
    # Container-local disk, never a mounted share.
    DJANGO_DB_PATH=/data/db.sqlite3

WORKDIR /app

# Requirements first so the layer caches across source changes.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# collectstatic needs a settings module that can import; supply a throwaway key
# so the build does not require the real secret.
RUN DJANGO_SECRET_KEY=build-only-not-a-secret \
    python manage.py collectstatic --noinput

RUN mkdir -p /data \
    && chmod +x entrypoint.sh \
    && adduser --disabled-password --gecos "" --uid 10001 logator \
    && chown -R logator:logator /app /data
USER logator

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=4).status==200 else 1)"

ENTRYPOINT ["./entrypoint.sh"]
