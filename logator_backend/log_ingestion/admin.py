from django.contrib import admin

from .models import Log


@admin.register(Log)
class LogAdmin(admin.ModelAdmin):
    list_display = ("timestamp", "service", "log_level", "log_tag", "short_message")
    list_filter = ("log_level", "log_tag", "service")
    search_fields = ("message",)
    date_hierarchy = "timestamp"
    list_select_related = ("service",)

    @admin.display(description="message")
    def short_message(self, obj):
        return obj.message[:80]
