# Logator

A log aggregation system. Services sign their log entries with an HMAC key and
POST them to an ingest endpoint; a dashboard lets you search, filter, and
live-tail them.

Django 5.2 + DRF on the backend, React 19 + TypeScript + Tailwind v4 on the
front, and a dependency-free Python SDK that plugs into the standard `logging`
module.

---

## Architecture

```mermaid
flowchart LR
    subgraph Your["Your applications"]
        A["App with<br/>logging.Handler"]
        B["Any HTTP client"]
    end

    subgraph Logator
        I["POST /api/v1/ingest/<br/>HMAC-signed"]
        DB[("SQLite<br/>WAL mode")]
        R["Read API<br/>list · tail · stats"]
        D["React dashboard"]
    end

    A -->|"batched, background thread"| I
    B -->|"single entry"| I
    I --> DB
    DB --> R
    R -->|"token auth"| D
```

Two authentication schemes, because the two kinds of traffic have different
needs:

| Traffic | Scheme | Why |
|---|---|---|
| Services sending logs | API key + HMAC-SHA256 signature | No session to maintain, replay-resistant, the key itself is never transmitted |
| Dashboard | DRF token (`Authorization: Token …`) | Interactive session, revocable at logout |

---

## Quick start

Two terminals. Backend first:

```bash
cd logator_backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

cp .env.example .env
python -c "from django.core.management.utils import get_random_secret_key as k; print(k())"
# paste the result into DJANGO_SECRET_KEY in .env

python manage.py migrate
python manage.py seed_demo        # demo user + 3 services + 20k logs
python manage.py runserver
```

Then the dashboard:

```bash
cd logator_dashboard
npm install
npm run dev
```

Open <http://localhost:5173> and sign in as **`demo` / `logator-demo-2026`**.

The API is at <http://localhost:8000/api/v1/>, with Swagger UI at
<http://localhost:8000/api/docs/>. The Vite dev server proxies `/api` to Django,
so development is same-origin and CORS cannot get in the way.

### Sending your first log

Create a service in the dashboard and copy the keys from the dialog — the secret
is shown once — then:

```bash
cd logator_sdk && pip install -e .
python demo/generate_logs.py --api-key <uuid> --secret-key <hex> --rate 5
```

Leave the live tail open in the dashboard and watch them arrive.

---

## The ingest protocol

Reimplementable in any language. `logator_sdk/src/logator/signing.py` is the
reference implementation and is about 40 lines.

Every ingest request carries three headers:

| Header | Value |
|---|---|
| `Api-Key` | The service's UUID |
| `Timestamp` | UNIX seconds. Must be within **300s** of server time. |
| `Hmac-Signature` | Hex HMAC-SHA256 of `body_bytes` followed by `timestamp_bytes`, keyed with the service's secret |

The signed message is **the exact request body bytes**, never a re-serialized
form of them. Serialize once, sign those bytes, send those bytes.

> This is the one thing implementations get wrong. If you parse the JSON and
> re-dump it before signing, any value whose representation is not stable
> round-trip will break — non-ASCII text above all, because `json.dumps` escapes
> to `\uXXXX` by default while the wire bytes were literal UTF-8. The symptom is
> a perfectly correct request rejected with a 401.

By hand:

```bash
BODY='{"timestamp":"2026-01-01T00:00:00Z","log_level":"INFO","log_tag":"api","message":"hello"}'
TS=$(date +%s)
SIG=$(printf '%s%s' "$BODY" "$TS" | openssl dgst -sha256 -hmac "$SECRET" -r | cut -d' ' -f1)

curl -X POST http://localhost:8000/api/v1/ingest/ \
  -H "Content-Type: application/json" -H "Api-Key: $API_KEY" \
  -H "Hmac-Signature: $SIG" -H "Timestamp: $TS" -d "$BODY"
```

`printf` rather than `echo`: `echo` appends a newline that is not part of the
signed bytes, and the request will be rejected.

Failures are always 4xx, never 5xx. A bad key, bad signature, malformed
timestamp, or a clock outside the window gives **401**; an invalid payload gives
**400** with per-field messages.

---

## API

Base path `/api/v1/`. Full schema at `/api/docs/`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `auth/register/` | — | Create account, returns a token |
| POST | `auth/login/` | — | Returns a token |
| POST | `auth/logout/` | Token | Invalidates the token |
| GET | `auth/me/` | Token | Current user |
| GET, POST | `services/` | Token | List / create. Create returns the secret **once**. |
| GET, PATCH, DELETE | `services/<id>/` | Token | Read / rename / delete |
| POST | `services/<id>/rotate-secret/` | Token | New secret, returned once |
| GET | `services/<id>/logs/` | Token | Paginated, filterable |
| GET | `services/<id>/logs/tail/` | Token | Incremental fetch by id cursor |
| GET | `services/<id>/stats/` | Token | Aggregations for the overview |
| POST | `ingest/` | HMAC | One entry |
| POST | `ingest/batch/` | HMAC | Up to 500 entries |

Log filters: `level` (comma-separated), `tag`, `start`, `end` (ISO 8601,
URL-encoded), `q` (message substring), `page`, `page_size`.

Accessing another user's service returns **404, not 403** — a 403 would confirm
the row exists and leak the id space.

---

## Using the SDK

```python
import logging
from logator import LogatorHandler

logging.getLogger().addHandler(
    LogatorHandler("http://localhost:8000", api_key, secret_key)
)
logging.getLogger("checkout").warning("card declined")
```

`emit()` never performs network I/O — records go onto a bounded queue and a
daemon thread ships them in batches, so a logging call cannot block on the
network or hang when the server is unreachable. Details in
[logator_sdk/README.md](logator_sdk/README.md).

---

## Development

```bash
# backend
cd logator_backend
pytest                    # 94 tests
pytest --cov=.
ruff check .

# frontend
cd logator_dashboard
npm run typecheck && npm run lint && npm test && npm run build
```

The frontend tests feed every generated chart source string to Mermaid's own
parser, so a malformed label or an empty dataset fails in CI rather than
rendering a blank card in the browser.

---

## Tradeoffs

Things this project deliberately does not do, and why. Most are right for a
single-user hobby deployment and wrong at scale.

**SQLite, one writer at a time.** WAL mode plus `transaction_mode="IMMEDIATE"`
and a busy timeout means readers never block and writers queue rather than
erroring out. But it is still one writer. Ingestion throughput is bounded by
that, and the fix is Postgres, not more tuning. Batch ingest exists partly so
each write-lock acquisition carries more rows.

**Secrets are stored in plaintext.** HMAC requires the server to hold the same
key the client signs with, so unlike a password it cannot be hashed at rest.
That is inherent to the scheme, not an oversight. The mitigations are that the
secret is returned exactly once at creation and once on rotation, never appears
in any list or detail response, and is hidden even from the Django admin.

**Ingest is at-least-once.** There is no nonce cache, so a request replayed
inside the 300-second window creates a duplicate row. A per-process cache would
only be best-effort across workers anyway, and the failure mode — one duplicate
log line — is not a security event.

**The dashboard token lives in `localStorage`,** which any injected script can
read. A cookie-less SPA with opaque tokens has no better option without adding
refresh-token machinery. The honest description is that this is a known
weakness, accepted for a hobby project.

**Live tail polls; it does not push.** SQLite has no `LISTEN`/`NOTIFY`, so an
SSE endpoint would poll the database internally *and* hold a worker open per
viewer — strictly worse under sync workers. The poll cursors on `id` rather than
`timestamp`, because `timestamp` is client-supplied and a drifted clock would
have its logs skipped forever by a time watermark.

**Message search is unindexed.** `LIKE '%q%'` cannot use a B-tree, so search
degrades to a scan bounded by the service partition. Fine at hobby volume;
SQLite FTS5 is the upgrade path.

**Stats always require a time range.** `TruncHour` compiles to a custom SQLite
function, so the `GROUP BY` cannot use an index — only the `WHERE service = ?
AND timestamp >= ?` is. That bound is what keeps aggregation cheap, which is why
there is no "all time" option.

**Every chart is single-series.** Charts are Mermaid `xychart-beta`, and
Mermaid draws multiple bar series at identical x positions and widths from a
shared baseline — so a second series paints over the first rather than stacking
or grouping beside it, and the shorter one becomes invisible. A
volume-stacked-by-level chart would therefore render something that lies about
its own data. Volume is one total series, errors get their own line, and the
level and tag cards keep a colour-coded count list beneath the (necessarily
monochrome) chart. Mermaid also emits no legend for named series.

### Security note on git history

Early history contains a hardcoded `SECRET_KEY` and a service signing key that
was committed in a migration. Both have been rotated and neither ever protected
anything real, so the history has not been rewritten. Treat any key visible in
commits before `f21bfd7` as public.

---

## Live demo

**https://victorious-rock-0de65e900.7.azurestaticapps.net** — sign in as
`demo` / `logator-demo-2026`.

The API idles to zero, so the first request after a quiet period takes a few
seconds and resets the data. That is deliberate; see below.

## Deploying

[DEPLOY.md](DEPLOY.md) covers a free-tier Azure deployment: dashboard on Static
Web Apps, API on Container Apps, image on GitHub Container Registry.

Two constraints are worth knowing before you start, and both are explained there
in full. The database is **ephemeral** — Azure's only persistent storage for
Container Apps is an SMB mount, and both SQLite and Microsoft state plainly that
SQLite must not run on one, so it lives on container-local disk and is rebuilt
from `seed_demo` on every cold start. And the app must **scale to zero** to stay
inside the free grant, which is what makes those cold starts happen. The
deployed dashboard shows a banner saying as much.

That makes the Azure deployment a showcase rather than a log store. Moving to
Postgres is the change that fixes both, and it is the one the Tradeoffs section
above already names.

## Status

Complete and running locally.
