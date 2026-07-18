from rest_framework.pagination import PageNumberPagination


class LogPagination(PageNumberPagination):
    """Page-number pagination so the log table can offer direct page access."""

    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 500
