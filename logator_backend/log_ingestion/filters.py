import django_filters

from .models import Log


class LogFilter(django_filters.FilterSet):
    level = django_filters.BaseInFilter(field_name="log_level", lookup_expr="in")
    tag = django_filters.CharFilter(field_name="log_tag", lookup_expr="exact")
    start = django_filters.IsoDateTimeFilter(field_name="timestamp", lookup_expr="gte")
    end = django_filters.IsoDateTimeFilter(field_name="timestamp", lookup_expr="lte")
    # Unindexable by design: LIKE '%q%' cannot use a B-tree. The service-scoped
    # queryset bounds the scan. FTS5 is the upgrade path if this ever hurts.
    q = django_filters.CharFilter(field_name="message", lookup_expr="icontains")

    class Meta:
        model = Log
        fields = ["level", "tag", "start", "end", "q"]
