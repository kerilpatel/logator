#!/bin/sh
set -e

# The database lives on the container's own local disk and is therefore
# ephemeral: Container Apps scales this revision to zero when idle, and the
# next cold start gets an empty filesystem. So it is built from scratch on
# every boot rather than migrated in place.
#
# Local disk is deliberate. Azure's persistent option is an Azure Files (SMB)
# mount, and both SQLite and Microsoft state plainly that SQLite must not run
# there -- WAL needs shared memory that network filesystems cannot provide.
# An ephemeral database is a demo limitation; a corrupted one is a bug.

echo "==> Building ephemeral database at ${DJANGO_DB_PATH:-db.sqlite3}"
python manage.py migrate --noinput

if [ "${LOGATOR_SEED_DEMO:-true}" = "true" ]; then
  echo "==> Seeding demo data"
  python manage.py seed_demo \
    --username "${LOGATOR_DEMO_USER:-demo}" \
    --password "${LOGATOR_DEMO_PASSWORD:-logator-demo-2026}" \
    --logs "${LOGATOR_DEMO_LOGS:-6000}" \
    --days "${LOGATOR_DEMO_DAYS:-14}"
fi

# A personal account has to be recreated at every boot too, or it exists only
# until the next cold start. Superuser, so it also opens /admin/.
if [ -n "${LOGATOR_ADMIN_USER:-}" ] && [ -n "${LOGATOR_ADMIN_PASSWORD:-}" ]; then
  echo "==> Seeding admin user '${LOGATOR_ADMIN_USER}'"
  # Credentials read from the environment inside python, never interpolated
  # into source - a quote in the password would otherwise break (or inject).
  python manage.py shell -c "
import os
from django.contrib.auth import get_user_model
User = get_user_model()
name = os.environ['LOGATOR_ADMIN_USER']
user, _ = User.objects.get_or_create(
    username=name, defaults={'email': f'{name}@logator.local'},
)
user.is_staff = True
user.is_superuser = True
user.set_password(os.environ['LOGATOR_ADMIN_PASSWORD'])
user.save()
"
fi

echo "==> Starting gunicorn on :${PORT:-8000}"
# Threads rather than extra workers: SQLite allows one writer, so more
# processes would only queue on the same lock while multiplying memory.
exec gunicorn logator_backend.wsgi:application \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${GUNICORN_WORKERS:-1}" \
  --threads "${GUNICORN_THREADS:-8}" \
  --timeout 60 \
  --access-logfile - \
  --error-logfile -
