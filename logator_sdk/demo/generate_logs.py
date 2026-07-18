#!/usr/bin/env python3
"""Stream realistic logs at a Logator service.

Gives the dashboard something moving to show during a demo -- run it with the
live tail open.

    python demo/generate_logs.py --api-key <uuid> --secret-key <hex> --rate 5
"""

from __future__ import annotations

import argparse
import random
import sys
import time

from logator import LogatorClient, LogatorError

LEVELS = [
    ("DEBUG", 18),
    ("INFO", 55),
    ("WARNING", 15),
    ("ERROR", 10),
    ("CRITICAL", 2),
]

TEMPLATES = {
    "DEBUG": ["cache hit for {key}", "resolved {n} routes in {ms}ms"],
    "INFO": [
        "request completed in {ms}ms",
        "user {n} signed in",
        "processed batch of {n} records",
    ],
    "WARNING": ["slow query took {ms}ms", "retrying upstream call (attempt {n})"],
    "ERROR": ["payment failed for order {n}", "upstream returned 502 after {ms}ms"],
    "CRITICAL": ["database connection pool exhausted", "unhandled exception in worker {n}"],
}

TAGS = ["payment", "cart", "auth", "db", "webhook"]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://localhost:8000")
    parser.add_argument("--api-key", required=True)
    parser.add_argument("--secret-key", required=True)
    parser.add_argument("--rate", type=float, default=3.0, help="Logs per second")
    parser.add_argument("--count", type=int, default=0, help="Stop after N logs (0 = forever)")
    args = parser.parse_args()

    client = LogatorClient(args.base_url, args.api_key, args.secret_key)
    levels = [level for level, _ in LEVELS]
    weights = [weight for _, weight in LEVELS]
    interval = 1.0 / args.rate if args.rate > 0 else 0

    print(f"Sending ~{args.rate}/s to {args.base_url}. Ctrl-C to stop.")
    sent = 0
    try:
        while args.count == 0 or sent < args.count:
            level = random.choices(levels, weights=weights)[0]
            message = random.choice(TEMPLATES[level]).format(
                key=f"user:{random.randint(1000, 9999)}",
                n=random.randint(1, 5000),
                ms=random.randint(3, 4200),
            )
            try:
                client.log(level, message, tag=random.choice(TAGS))
                sent += 1
                print(f"\r{sent} sent", end="", flush=True)
            except LogatorError as exc:
                print(f"\n{exc}", file=sys.stderr)
                return 1
            time.sleep(interval)
    except KeyboardInterrupt:
        pass

    print(f"\nStopped after {sent} logs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
