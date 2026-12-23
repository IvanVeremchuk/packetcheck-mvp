"""
One check number is run and charged once.

The page gives every check a random number. When the connection breaks before the answer arrives, the page
asks again with the same number, marked as a repeat. A repeat gets the kept answer or waits for the run that
is still going. It never starts a run: when the number is not known here, the visitor decides.

Answers are kept in the memory of this process only: never in a file, a database or a log, and only for
the account that asked. A restart forgets them.
"""
import threading
import time

# Long enough to notice a lost connection and ask again. Shorter than the 15 quiet minutes after which the
# host stops the server.
KEEP_SECONDS = 10 * 60
MAX_KEPT = 500  # answers, for all accounts together: a few megabytes. Over it an answer is just not kept.
MAX_WAITING = 10  # repeats, for all accounts together: each one that waits holds a server thread
MAX_WAIT_SECONDS = 5 * 60


class StillRunning(Exception):
    """The check has not finished and this repeat cannot wait (any longer)."""


class Unknown(Exception):
    """No check with this number is running or kept. Nothing was run."""


class _Check:
    def __init__(self):
        self.finished = threading.Event()
        self.answer = None
        self.error: Exception | None = Unknown()  # until there is an answer
        self.until = float("inf")


_checks: dict[tuple, _Check] = {}
_lock = threading.Lock()
_places = threading.BoundedSemaphore(MAX_WAITING)


def _drop_old() -> None:
    now = time.monotonic()
    for key in [key for key, check in _checks.items() if check.until < now]:
        del _checks[key]


def _keep_dropping() -> None:
    while True:
        time.sleep(5)
        with _lock:
            _drop_old()


threading.Thread(target=_keep_dropping, daemon=True).start()


def run_once(key: tuple, repeat: bool, run):
    """
    Return (answer, repeated). run() is called only for a new number that is not marked as a repeat.

    run() returns (answer, charged). Only a charged answer is kept.
    """
    with _lock:
        _drop_old()
        check = _checks.get(key)
        first = check is None
        if first:
            if repeat:
                raise Unknown
            check = _checks[key] = _Check()

    if first:
        charged = False
        try:
            check.answer, charged = run()
            check.error = None
            return check.answer, False
        except Exception as error:
            check.error = error
            raise
        finally:
            with _lock:
                if charged and len(_checks) <= MAX_KEPT:
                    check.until = time.monotonic() + KEEP_SECONDS
                else:
                    del _checks[key]
            check.finished.set()

    if not check.finished.is_set():
        if not _places.acquire(blocking=False):
            raise StillRunning
        try:
            if not check.finished.wait(MAX_WAIT_SECONDS):
                raise StillRunning
        finally:
            _places.release()
    if check.error:
        raise check.error
    return check.answer, True
