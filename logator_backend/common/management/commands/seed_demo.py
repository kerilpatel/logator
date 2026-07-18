"""Populate the database with a realistic demo dataset."""

import random
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from log_ingestion.models import Log
from service_registration.models import Service

LEVEL_WEIGHTS = [
    ("DEBUG", 18),
    ("INFO", 55),
    ("WARNING", 15),
    ("ERROR", 10),
    ("CRITICAL", 2),
]

SERVICE_BLUEPRINTS = [
    (
        "checkout-api",
        "Payments and cart checkout service",
        ["payment", "cart", "webhook", "auth", "db"],
    ),
    (
        "search-indexer",
        "Background indexing worker",
        ["indexer", "queue", "elastic", "db"],
    ),
    (
        "web-frontend",
        "Server-side rendered storefront",
        ["render", "cdn", "session", "api"],
    ),
]

MESSAGES = {
    "DEBUG": [
        "cache hit for key {k}",
        "resolved {n} routes in {ms}ms",
        "connection pool size now {n}",
    ],
    "INFO": [
        "request completed in {ms}ms",
        "user {n} signed in",
        "processed batch of {n} records",
        "published event to topic orders",
    ],
    "WARNING": [
        "slow query took {ms}ms",
        "retrying upstream call (attempt {n})",
        "cache miss rate above threshold",
        "deprecated endpoint called by client",
    ],
    "ERROR": [
        "payment failed for order {n}",
        "upstream returned 502 after {ms}ms",
        "failed to serialize response for user {n}",
        "connection reset by peer",
    ],
    "CRITICAL": [
        "database connection pool exhausted",
        "unhandled exception in worker {n}",
        "disk usage at 97%, writes failing",
    ],
}


class Command(BaseCommand):
    help = "Create a demo user, services, and a realistic spread of logs."

    def add_arguments(self, parser):
        parser.add_argument("--username", default="demo")
        parser.add_argument("--password", default="logator-demo-2026")
        parser.add_argument("--email", default="demo@logator.dev")
        parser.add_argument("--logs", type=int, default=20000, help="Total logs to create")
        parser.add_argument("--days", type=int, default=14, help="Days of history")
        parser.add_argument("--reset", action="store_true", help="Delete existing demo data first")

    def handle(self, *args, **options):
        User = get_user_model()
        username = options["username"]

        user, created = User.objects.get_or_create(
            username=username, defaults={"email": options["email"]}
        )
        if created:
            user.set_password(options["password"])
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Created user '{username}'"))
        else:
            self.stdout.write(f"Reusing existing user '{username}'")

        if options["reset"]:
            deleted, _ = Service.objects.filter(user=user).delete()
            self.stdout.write(f"Cleared {deleted} existing rows")

        now = timezone.now()
        start = now - timedelta(days=options["days"])
        per_service = options["logs"] // len(SERVICE_BLUEPRINTS)

        levels = [lvl for lvl, _ in LEVEL_WEIGHTS]
        weights = [w for _, w in LEVEL_WEIGHTS]

        for name, description, tags in SERVICE_BLUEPRINTS:
            service, svc_created = Service.objects.get_or_create(
                user=user, name=name, defaults={"description": description}
            )
            verb = "Created" if svc_created else "Reusing"

            # Two bursts so the volume chart has visible shape rather than noise.
            bursts = [
                start + timedelta(days=options["days"] * f, hours=random.uniform(-2, 2))
                for f in (0.35, 0.78)
            ]

            batch = []
            for _ in range(per_service):
                if random.random() < 0.18:
                    centre = random.choice(bursts)
                    ts = centre + timedelta(minutes=random.gauss(0, 45))
                    ts = min(max(ts, start), now)
                    level = random.choices(levels, weights=[5, 25, 25, 35, 10])[0]
                else:
                    ts = start + timedelta(seconds=random.random() * (now - start).total_seconds())
                    level = random.choices(levels, weights=weights)[0]

                template = random.choice(MESSAGES[level])
                message = template.format(
                    k=f"user:{random.randint(1000, 9999)}",
                    n=random.randint(1, 5000),
                    ms=random.randint(3, 4200),
                )
                batch.append(
                    Log(
                        service=service,
                        timestamp=ts,
                        log_level=level,
                        log_tag=random.choice(tags),
                        message=message,
                    )
                )

            Log.objects.bulk_create(batch, batch_size=1000)
            self.stdout.write(f"{verb} '{name}' with {len(batch)} logs")

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        self.stdout.write(f"  username: {username}")
        self.stdout.write(f"  password: {options['password']}")
