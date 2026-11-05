"""Sync worker: the in-process queue and threads (architecture.md → sync runner ②, ⑧)."""

import threading
import time

import pytest

from app.services.sync_worker import SyncWorker


class Runs:
    """A run function that records its calls and, if `hold` is set, waits for `release`."""

    def __init__(self, hold: bool = False):
        self.calls: list[int] = []
        self.started = threading.Event()
        self.release = threading.Event()
        self.finished: list[int] = []
        if not hold:
            self.release.set()

    def __call__(self, reg_id: int) -> None:
        self.calls.append(reg_id)
        self.started.set()
        self.release.wait(5)
        self.finished.append(reg_id)


def wait_for(cond, timeout: float = 5) -> None:
    end = time.monotonic() + timeout
    while not cond():
        assert time.monotonic() < end, "timed out"
        time.sleep(0.01)


@pytest.fixture
def stop():
    workers: list[SyncWorker] = []
    yield workers.append
    for w in workers:
        w.shutdown(1)


def test_a_submitted_registration_runs_on_a_worker_thread(stop):
    runs = Runs()
    w = SyncWorker(runs, workers=2, queue_size=10)
    stop(w)
    assert w.submit(7) is True
    wait_for(lambda: runs.finished == [7])


def test_submit_never_waits_and_a_full_queue_drops_it(stop):
    runs = Runs(hold=True)
    w = SyncWorker(runs, workers=1, queue_size=1)
    stop(w)
    w.submit(1)
    assert runs.started.wait(5)  # the only worker is busy with 1
    assert w.submit(2) is True  # queued
    t0 = time.monotonic()
    assert w.submit(3) is False  # full
    assert time.monotonic() - t0 < 0.1
    runs.release.set()
    wait_for(lambda: runs.finished == [1, 2])


def test_free_is_the_room_left_in_the_queue_and_none_once_closed():
    runs = Runs(hold=True)
    w = SyncWorker(runs, workers=1, queue_size=2)
    w.submit(1)
    assert runs.started.wait(5)
    assert w.free() == 2  # the running one is out of the queue
    w.submit(2)
    assert w.free() == 1
    runs.release.set()
    w.shutdown(5)
    assert w.free() == 0


def test_an_id_already_in_the_queue_is_not_added_twice(stop):
    runs = Runs(hold=True)
    w = SyncWorker(runs, workers=1, queue_size=5)
    stop(w)
    w.submit(1)
    assert runs.started.wait(5)
    assert w.submit(2) is True
    assert w.submit(2) is True
    w.submit(1)  # running, not queued: may queue again
    runs.release.set()
    wait_for(lambda: len(runs.finished) == 3)
    assert runs.calls == [1, 2, 1]


def test_a_failing_run_does_not_stop_the_worker(stop):
    calls = []

    def run(reg_id):
        calls.append(reg_id)
        if reg_id == 1:
            raise RuntimeError("boom")

    w = SyncWorker(run, workers=1, queue_size=5)
    stop(w)
    w.submit(1)
    w.submit(2)
    wait_for(lambda: calls == [1, 2])


def test_shutdown_refuses_new_ones_and_waits_for_the_running_one():
    runs = Runs(hold=True)
    w = SyncWorker(runs, workers=1, queue_size=5)
    w.submit(1)
    assert runs.started.wait(5)
    w.submit(2)
    threading.Timer(0.2, runs.release.set).start()
    w.shutdown(5)
    assert runs.finished == [1]  # waited for 1; 2 stays for sync-retry
    assert w.submit(3) is False


def test_shutdown_waits_at_most_the_timeout():
    runs = Runs(hold=True)
    w = SyncWorker(runs, workers=1, queue_size=5)
    w.submit(1)
    assert runs.started.wait(5)
    t0 = time.monotonic()
    w.shutdown(0.2)
    assert time.monotonic() - t0 < 1
    runs.release.set()
