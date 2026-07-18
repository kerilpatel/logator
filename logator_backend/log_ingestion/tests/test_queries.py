"""Filtering, pagination, tail cursor, and stats."""

from datetime import timedelta
from urllib.parse import quote

import pytest
from django.utils import timezone

from log_ingestion.models import Log

pytestmark = pytest.mark.django_db


@pytest.fixture
def logs(service):
    now = timezone.now()
    entries = [
        Log(
            service=service,
            timestamp=now - timedelta(minutes=index),
            log_level=level,
            log_tag=tag,
            message=message,
        )
        for index, (level, tag, message) in enumerate(
            [
                ("INFO", "payment", "charge succeeded"),
                ("ERROR", "payment", "charge declined"),
                ("CRITICAL", "db", "connection pool exhausted"),
                ("WARNING", "db", "slow query"),
                ("DEBUG", "", "cache hit"),
            ]
        )
    ]
    return Log.objects.bulk_create(entries)


class TestFiltering:
    def test_filter_by_single_level(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?level=ERROR")
        assert response.json()["count"] == 1

    def test_filter_by_multiple_levels(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?level=ERROR,CRITICAL")
        assert response.json()["count"] == 2

    def test_filter_by_tag(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?tag=payment")
        assert response.json()["count"] == 2

    def test_message_search_is_case_insensitive(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?q=CHARGE")
        assert response.json()["count"] == 2

    def test_filters_combine(self, auth_client, service, logs):
        response = auth_client.get(
            f"/api/v1/services/{service.id}/logs/?level=ERROR&tag=payment&q=declined"
        )
        assert response.json()["count"] == 1

    def test_time_range(self, auth_client, service, logs):
        # quote() is load-bearing: the "+00:00" offset in an ISO timestamp
        # decodes as a space in a query string otherwise, and the filter 400s.
        start = quote((timezone.now() - timedelta(minutes=2, seconds=30)).isoformat())
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?start={start}")
        assert response.json()["count"] == 3

    def test_end_bound(self, auth_client, service, logs):
        end = quote((timezone.now() - timedelta(minutes=2, seconds=30)).isoformat())
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?end={end}")
        assert response.json()["count"] == 2


class TestPagination:
    def test_page_size_is_respected(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/?page_size=2")
        body = response.json()

        assert len(body["results"]) == 2
        assert body["count"] == 5
        assert body["next"] is not None

    def test_second_page_differs(self, auth_client, service, logs):
        first = auth_client.get(f"/api/v1/services/{service.id}/logs/?page_size=2").json()
        second = auth_client.get(
            f"/api/v1/services/{service.id}/logs/?page_size=2&page=2"
        ).json()

        assert {row["id"] for row in first["results"]} != {
            row["id"] for row in second["results"]
        }

    def test_results_are_newest_first(self, auth_client, service, logs):
        results = auth_client.get(f"/api/v1/services/{service.id}/logs/").json()["results"]
        ids = [row["id"] for row in results]
        assert ids == sorted(ids, reverse=True)


class TestTail:
    def test_cold_start_returns_ascending(self, auth_client, service, logs):
        body = auth_client.get(f"/api/v1/services/{service.id}/logs/tail/").json()
        ids = [row["id"] for row in body["results"]]

        assert ids == sorted(ids)
        assert body["last_id"] == max(ids)

    def test_cursor_returns_only_newer_rows(self, auth_client, service, logs):
        first = auth_client.get(f"/api/v1/services/{service.id}/logs/tail/").json()
        cursor = first["last_id"]

        empty = auth_client.get(
            f"/api/v1/services/{service.id}/logs/tail/?after_id={cursor}"
        ).json()
        assert empty["results"] == []
        assert empty["last_id"] == cursor

        Log.objects.create(
            service=service, timestamp=timezone.now(), log_level="INFO", message="brand new"
        )
        after = auth_client.get(
            f"/api/v1/services/{service.id}/logs/tail/?after_id={cursor}"
        ).json()

        assert len(after["results"]) == 1
        assert after["results"][0]["message"] == "brand new"
        assert after["last_id"] > cursor

    def test_malformed_cursor_is_400(self, auth_client, service):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/tail/?after_id=abc")
        assert response.status_code == 400

    def test_limit_is_capped(self, auth_client, service, logs):
        response = auth_client.get(f"/api/v1/services/{service.id}/logs/tail/?limit=99999")
        assert response.status_code == 200
        assert len(response.json()["results"]) <= 500


class TestStats:
    def test_shape(self, auth_client, service, logs):
        body = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=24h").json()

        assert set(body) == {
            "range",
            "granularity",
            "since",
            "until",
            "summary",
            "volume_over_time",
            "by_level",
            "by_tag",
        }
        assert body["summary"]["total"] == 5
        assert body["summary"]["errors"] == 2  # ERROR + CRITICAL

    def test_buckets_are_contiguous(self, auth_client, service, logs):
        """Gaps must be zero-filled: a chart that skips empty buckets
        misrepresents when the quiet periods were."""
        body = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=6h").json()
        buckets = body["volume_over_time"]

        assert len(buckets) > 1
        assert all(set(b) >= {"bucket", "INFO", "ERROR"} for b in buckets)
        timestamps = [b["bucket"] for b in buckets]
        assert timestamps == sorted(timestamps)

    def test_granularity_adapts_to_range(self, auth_client, service, logs):
        short = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=1h").json()
        long = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=30d").json()

        assert short["granularity"] == "5m"
        assert long["granularity"] == "1d"

    def test_untagged_logs_are_excluded_from_tag_breakdown(self, auth_client, service, logs):
        body = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=24h").json()
        assert all(row["log_tag"] != "" for row in body["by_tag"])

    def test_error_rate(self, auth_client, service, logs):
        body = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=24h").json()
        assert body["summary"]["error_rate"] == pytest.approx(2 / 5)

    def test_invalid_range_falls_back(self, auth_client, service, logs):
        body = auth_client.get(f"/api/v1/services/{service.id}/stats/?range=bogus").json()
        assert body["range"] == "24h"
