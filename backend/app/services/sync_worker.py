"""Sync worker: a bounded queue of Registration IDs and a few threads in the Backend process
(architecture.md → sync runner ②, ⑧).

Submitting never waits: a full queue drops the ID and `sync-retry` picks it up later from
SYNC_STATE, so nothing is lost. An ID already waiting in the queue is not added again.
"""

import logging
import queue
import threading
import time
from collections.abc import Callable

log = logging.getLogger(__name__)

# The process's Sync worker, installed at startup; None (e.g. before startup) drops submits.
_current: "SyncWorker | None" = None


def install(worker: "SyncWorker | None") -> None:
    global _current
    _current = worker


def submit(reg_id: int) -> bool:
    return _current.submit(reg_id) if _current is not None else False


def free() -> int:
    return _current.free() if _current is not None else 0


class SyncWorker:
    def __init__(self, run: Callable[[int], None], *, workers: int, queue_size: int):
        self._run = run
        self._queue: queue.Queue[int] = queue.Queue(maxsize=queue_size)
        self._queued: set[int] = set()
        self._lock = threading.Lock()
        self._closed = threading.Event()
        self._threads = [
            threading.Thread(target=self._loop, name=f"sync-worker-{n}", daemon=True)
            for n in range(workers)
        ]
        for t in self._threads:
            t.start()

    def submit(self, reg_id: int) -> bool:
        """False when closed or full; True when queued or already waiting."""
        with self._lock:
            if self._closed.is_set():
                return False
            if reg_id in self._queued:
                return True
            try:
                self._queue.put_nowait(reg_id)
            except queue.Full:
                return False
            self._queued.add(reg_id)
            return True

    def free(self) -> int:
        """How many more IDs the queue takes now (`sync-retry` hands off no more than this)."""
        with self._lock:
            if self._closed.is_set():
                return 0
            return self._queue.maxsize - self._queue.qsize()

    def shutdown(self, timeout: float) -> None:
        """Takes no new IDs and waits up to `timeout` seconds for the runs in progress; IDs
        still queued stay for `sync-retry`."""
        with self._lock:
            self._closed.set()
        end = time.monotonic() + timeout
        for t in self._threads:
            t.join(max(0.0, end - time.monotonic()))

    def _loop(self) -> None:
        while not self._closed.is_set():
            try:
                reg_id = self._queue.get(timeout=0.1)
            except queue.Empty:
                continue
            with self._lock:
                self._queued.discard(reg_id)
                if self._closed.is_set():
                    return
            try:
                self._run(reg_id)
            except Exception:
                log.exception("sync run failed for registration %s", reg_id)
