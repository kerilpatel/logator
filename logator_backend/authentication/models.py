from django.contrib.auth.models import AbstractUser
from django.db import models


class CustomUser(AbstractUser):
    # `username` is unique but deliberately not the primary key: a varchar PK
    # propagates into every FK and makes usernames permanently unchangeable.
    username = models.CharField(max_length=150, unique=True)
    email = models.EmailField(unique=True)

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["email"]

    def __str__(self):
        return self.username
