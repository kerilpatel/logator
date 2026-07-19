# Logator

**A log aggregator that doesn't bill you like Datadog.**

I was tired of log SaaS pricing — hobby projects don't need a $30/month observability platform just so I can see why a cron job failed. So I built Logator: a small, self-hosted log aggregation system you run on your own box (or Azure's free tier). Services sign their log entries with an HMAC key and POST them to an ingest endpoint; a dashboard lets you search, filter, and live-tail them.

## The idea

- **Your infrastructure, your logs.** No per-GB ingest pricing, no retention tiers, no agent phoning home. One Django app, one SQLite file, one dashboard.
- **HMAC-signed ingest.** Services authenticate with an API key + HMAC-SHA256 signature over the raw request body — replay-resistant, and the secret never travels on the wire. The protocol is ~40 lines to reimplement in any language ([reference](logator_sdk/src/logator/signing.py)).
- **A logging SDK that can't hurt you.** The dependency-free Python SDK plugs into the standard `logging` module; `emit()` never does network I/O — records go onto a bounded queue and a daemon thread ships them in batches, so a logging call can never block your app.

## Tech stack

- **Backend:** Django 5.2 + DRF, SQLite in WAL mode — ingest, read/tail/stats APIs, token auth for the dashboard
- **Dashboard:** React 19 + TypeScript + Tailwind v4, with live tail and Mermaid stat charts
- **SDK:** Pure-Python `logging.Handler`, zero dependencies

## Run it

```bash
# backend
cd logator_backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env   # set DJANGO_SECRET_KEY
python manage.py migrate && python manage.py seed_demo
python manage.py runserver

# dashboard (second terminal)
cd logator_dashboard
npm install && npm run dev
```

Open <http://localhost:5173> and sign in as `demo` / `logator-demo-2026`. Swagger UI is at <http://localhost:8000/api/docs/>.

## Live demo

**https://logator.kerilpatel.com** — same demo login. It runs on Azure's free tier, scales to zero, and reseeds on cold start, so treat it as a showcase, not a log store. [DEPLOY.md](DEPLOY.md) has the full free-tier Azure setup.

> **Security note:** early git history contains a since-rotated `SECRET_KEY` and signing key that never protected anything real. Treat any key visible in commits before `f21bfd7` as public.
