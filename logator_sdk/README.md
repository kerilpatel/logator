# logator

Python client for [Logator](../README.md), a log aggregation service.

No runtime dependencies — the client uses `urllib` from the standard library.

```bash
pip install -e .
```

## Sending logs directly

```python
from logator import LogatorClient

client = LogatorClient(
    base_url="http://localhost:8000",
    api_key="your-service-api-key",
    secret_key="your-service-secret-key",
)

client.info("service started", tag="startup")
client.error("payment failed for order 4821", tag="payment")
```

Batching is one request and one database write-lock acquisition instead of N:

```python
client.log_batch([
    {"level": "INFO", "message": "processed 500 records", "tag": "worker"},
    {"level": "WARNING", "message": "queue depth rising", "tag": "worker"},
])
```

## As a logging handler

The reason to install this rather than sign requests yourself. Three lines, and
every existing `logger` call in your app also flows to Logator:

```python
import logging
from logator import LogatorHandler

logging.getLogger().addHandler(
    LogatorHandler("http://localhost:8000", api_key, secret_key)
)

logging.getLogger("checkout").warning("card declined")
```

`emit()` never performs network I/O. Records go onto a bounded queue and a
daemon thread ships them in batches — a logging call cannot block on the network
or hang if the server is unreachable. When the queue is full the oldest entries
are dropped, so a burst loses history rather than memory. Delivery is therefore
best-effort by design; `handler.dropped` counts what was lost.

The logger name becomes the log tag unless you pass `tag=`.

## Errors

| Exception | Cause |
|---|---|
| `LogatorAuthError` | Bad key or secret, or a clock more than 5 minutes off |
| `LogatorValidationError` | Server rejected the payload; `.errors` has the detail |
| `LogatorTransportError` | Connection refused, timeout, DNS failure |

All inherit from `LogatorError`.

## The signing protocol

`signing.py` is dependency-free and about 40 lines so this can be reimplemented
in any language. Every ingest request carries three headers:

| Header | Value |
|---|---|
| `Api-Key` | The service's UUID |
| `Timestamp` | UNIX seconds, must be within 300s of server time |
| `Hmac-Signature` | Hex HMAC-SHA256 of `body_bytes + timestamp_bytes`, keyed with the secret |

The signed message is **the exact request body bytes**, never a re-serialized
form of them. Serialize once, sign those bytes, send those bytes. Re-encoding
between signing and sending breaks on any value whose JSON representation is not
stable round-trip — non-ASCII text above all, since `json.dumps` escapes to
`\uXXXX` by default while the wire bytes were literal UTF-8.

Verify by hand:

```bash
BODY='{"timestamp":"2026-01-01T00:00:00Z","log_level":"INFO","log_tag":"x","message":"hello"}'
TS=$(date +%s)
SIG=$(printf '%s%s' "$BODY" "$TS" | openssl dgst -sha256 -hmac "$SECRET" -r | cut -d' ' -f1)

curl -X POST http://localhost:8000/api/v1/ingest/ \
  -H "Content-Type: application/json" -H "Api-Key: $API_KEY" \
  -H "Hmac-Signature: $SIG" -H "Timestamp: $TS" -d "$BODY"
```

`printf` matters: `echo` appends a newline that is not part of the signed bytes,
and the request will be rejected.

## Demo generator

```bash
python demo/generate_logs.py --api-key <uuid> --secret-key <hex> --rate 5
```

Streams realistic logs so the dashboard has something moving to show. Run it
with the live tail open.
