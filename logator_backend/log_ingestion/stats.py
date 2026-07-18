"""Aggregations powering the dashboard charts."""

from datetime import timedelta

from django.db.models import Count, Max, Min, Q
from django.db.models.functions import TruncDay, TruncHour, TruncMinute
from django.utils import timezone

from .models import Log

RANGES = {
    "1h": timedelta(hours=1),
    "6h": timedelta(hours=6),
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
    "30d": timedelta(days=30),
}
DEFAULT_RANGE = "24h"

TOP_TAG_LIMIT = 8


def _granularity(window: timedelta):
    """Keep bucket counts legible: a fixed unit gives 4 points at 4h or 8760 at 1y."""
    if window <= timedelta(hours=6):
        return TruncMinute, timedelta(minutes=5), "5m"
    if window <= timedelta(days=7):
        return TruncHour, timedelta(hours=1), "1h"
    return TruncDay, timedelta(days=1), "1d"


def _floor(dt, step: timedelta):
    if step >= timedelta(days=1):
        return dt.replace(hour=0, minute=0, second=0, microsecond=0)
    if step >= timedelta(hours=1):
        return dt.replace(minute=0, second=0, microsecond=0)
    minute = (dt.minute // 5) * 5
    return dt.replace(minute=minute, second=0, microsecond=0)


def build_stats(service, range_key: str = DEFAULT_RANGE) -> dict:
    window = RANGES.get(range_key, RANGES[DEFAULT_RANGE])
    now = timezone.now()
    since = now - window

    # The range is mandatory: TruncHour compiles to a custom SQLite function so
    # the GROUP BY cannot use an index. What *is* indexed is this WHERE clause,
    # which bounds the scan to one service's window.
    qs = Log.objects.filter(service=service, timestamp__gte=since, timestamp__lte=now)

    trunc, step, step_label = _granularity(window)

    raw_buckets = (
        qs.annotate(bucket=trunc("timestamp"))
        .values("bucket", "log_level")
        .annotate(count=Count("id"))
        .order_by("bucket")
    )

    levels = list(Log.LogLevelChoices.values)
    by_bucket: dict = {}
    for row in raw_buckets:
        if row["bucket"] is None:
            continue
        slot = by_bucket.setdefault(row["bucket"], dict.fromkeys(levels, 0))
        slot[row["log_level"]] = row["count"]

    # Empty buckets are absent from the ORM result. Leaving them out would let a
    # chart draw straight through a quiet period as if it never happened.
    volume_over_time = []
    cursor = _floor(since, step)
    end = _floor(now, step)
    while cursor <= end:
        counts = by_bucket.get(cursor, dict.fromkeys(levels, 0))
        volume_over_time.append(
            {"bucket": cursor.isoformat(), **{lvl: counts.get(lvl, 0) for lvl in levels}}
        )
        cursor += step

    by_level = list(qs.values("log_level").annotate(count=Count("id")).order_by("-count"))

    tag_rows = list(
        qs.exclude(log_tag="")
        .values("log_tag")
        .annotate(count=Count("id"))
        .order_by("-count")[: TOP_TAG_LIMIT + 1]
    )
    by_tag = [{"log_tag": r["log_tag"], "count": r["count"]} for r in tag_rows[:TOP_TAG_LIMIT]]
    if len(tag_rows) > TOP_TAG_LIMIT:
        tagged_total = qs.exclude(log_tag="").count()
        shown = sum(r["count"] for r in by_tag)
        remainder = tagged_total - shown
        if remainder > 0:
            by_tag.append({"log_tag": "Other", "count": remainder})

    summary = qs.aggregate(
        total=Count("id"),
        errors=Count("id", filter=Q(log_level__in=["ERROR", "CRITICAL"])),
        first_seen=Min("timestamp"),
        last_seen=Max("timestamp"),
    )
    total = summary["total"] or 0
    summary["error_rate"] = round(summary["errors"] / total, 4) if total else 0.0

    return {
        "range": range_key if range_key in RANGES else DEFAULT_RANGE,
        "granularity": step_label,
        "since": since.isoformat(),
        "until": now.isoformat(),
        "summary": summary,
        "volume_over_time": volume_over_time,
        "by_level": by_level,
        "by_tag": by_tag,
    }
