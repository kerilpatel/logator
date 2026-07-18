"""Structural guards against regressions that are invisible at runtime."""

from io import StringIO

import pytest
from django.core.management import call_command
from django.db import connection

from log_ingestion.models import Log


@pytest.mark.django_db
def test_no_missing_migrations():
    """A field default that is computed at import rather than passed as a
    callable makes the autodetector emit a new AlterField on every run. This
    catches that class of bug, which previously caused four "redid migrations"
    commits."""
    out = StringIO()
    try:
        call_command("makemigrations", "--check", "--dry-run", stdout=out, stderr=out)
    except SystemExit:
        pytest.fail(f"Uncommitted model changes detected:\n{out.getvalue()}")
    else:
        assert "No changes detected" in out.getvalue() or out.getvalue().strip() == ""


@pytest.mark.django_db
def test_log_queries_use_an_index_not_a_scan(service):
    """Every log query is service-scoped; the composite index led by `service`
    is what keeps that bounded."""
    plan = Log.objects.filter(service=service, id__gt=0).order_by("id").explain()
    assert "SCAN" not in plan.upper() or "INDEX" in plan.upper()


@pytest.mark.django_db
def test_expected_indexes_exist():
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='log_ingestion_log'"
        )
        names = {row[0] for row in cursor.fetchall()}

    assert {"log_svc_id_desc", "log_svc_ts_desc", "log_svc_lvl_ts", "log_svc_tag_ts"} <= names
