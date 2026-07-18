"""A logging.Handler that ships records to Logator.

Integration is three lines, after which every existing logger call flows to
Logator as well as wherever it already went:

    import logging
    from logator import LogatorHandler

    logging.getLogger().addHandler(LogatorHandler(base_url, api_key, secret_key))
"""

from __future__ import annotations

import atexit
import logging
import queue
import threading
from datetime import datetime, timezone

from .client import MAX_BATCH_SIZE, LogatorClient

__all__ = ["LogatorHandler"]

_SENTINEL = object()

# Python has TRACE-like levels below DEBUG and FATAL above CRITICAL; map
# anything unrecognized onto the nearest level Logator accepts.
_LEVEL_MAP = {
    "NOTSET": "DEBUG",
    "TRACE": "DEBUG",
    "DEBUG": "DEBUG",
    "INFO": "INFO",
    "WARN": "WARNING",
    "WARNING": "WARNING",
    "ERROR": "ERROR",
    "FATAL": "CRITICAL",
    "CRITICAL": "CRITICAL",
}


class LogatorHandler(logging.Handler):
    """Buffers records and ships them from a background thread.

    emit() never performs network I/O. A handler that can block the calling
    thread on an HTTP request is worse than no handler at all -- it turns a
    logging statement into a latency risk and, if the server is unreachable,
    into a hang. Records are queued instead, and the oldest are dropped when
    the queue is full so that logging can never exhaust memory either.
    """

    def __init__(
        self,
        base_url: str,
        api_key: str,
        secret_key: str,
        *,
        level: int = logging.NOTSET,
        tag: str | None = None,
        queue_size: int = 10_000,
        batch_size: int = 100,
        flush_interval: float = 2.0,
        timeout: float = 5.0,
    ):
        super().__init__(level)
        self.client = LogatorClient(base_url, api_key, secret_key, timeout=timeout)
        self.tag = tag
        self.batch_size = min(batch_size, MAX_BATCH_SIZE)
        self.flush_interval = flush_interval
        self.dropped = 0

        self._queue: queue.Queue = queue.Queue(maxsize=queue_size)
        self._stopping = threading.Event()
        self._worker = threading.Thread(
            target=self._run, name="logator-handler", daemon=True
        )
        self._worker.start()
        atexit.register(self.close)

    def emit(self, record: logging.LogRecord) -> None:
        try:
            entry = {
                "level": _LEVEL_MAP.get(record.levelname.upper(), "INFO"),
                # The logger name is the natural grouping key.
                "tag": (self.tag or record.name)[:50],
                "message": self.format(record),
                "timestamp": datetime.fromtimestamp(
                    record.created, tz=timezone.utc
                ).isoformat(),
            }
        except Exception:  # noqa: BLE001 - formatting must never raise into the caller
            self.handleError(record)
            return

        try:
            self._queue.put_nowait(entry)
        except queue.Full:
            # Drop the oldest so a burst loses history rather than the present.
            try:
                self._queue.get_nowait()
                self._queue.put_nowait(entry)
            except (queue.Empty, queue.Full):
                pass
            self.dropped += 1

    def flush(self) -> None:
        """Block until the queue drains. Mainly useful in tests."""
        self._queue.join()

    def close(self) -> None:
        if self._stopping.is_set():
            return
        self._stopping.set()
        try:
            self._queue.put_nowait(_SENTINEL)
        except queue.Full:
            pass
        self._worker.join(timeout=self.client.timeout + 1)
        super().close()

    # -- worker -------------------------------------------------------------

    def _run(self) -> None:
        batch: list[dict] = []
        while True:
            try:
                item = self._queue.get(timeout=self.flush_interval)
            except queue.Empty:
                # Idle tick: ship whatever has accumulated.
                self._ship(batch)
                batch = []
                if self._stopping.is_set():
                    return
                continue

            if item is _SENTINEL:
                self._queue.task_done()
                self._ship(batch)
                return

            batch.append(item)
            self._queue.task_done()
            if len(batch) >= self.batch_size:
                self._ship(batch)
                batch = []

    def _ship(self, batch: list[dict]) -> None:
        if not batch:
            return
        try:
            self.client.log_batch(batch)
        except Exception:  # noqa: BLE001
            # Never raise out of the worker: a logging backend being down must
            # not take the application with it.
            self.dropped += len(batch)
