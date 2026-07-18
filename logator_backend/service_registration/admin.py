from django.contrib import admin

from .models import Service


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "api_key", "created_at")
    list_filter = ("created_at",)
    search_fields = ("name", "description", "user__username")
    readonly_fields = ("api_key", "created_at", "updated_at")
    # secret_key is intentionally never rendered, even to staff.
    exclude = ("secret_key",)
