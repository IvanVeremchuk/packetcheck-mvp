"""
The same check asked for twice is run and charged once.

The page gives every press of the button its own random number. A connection can break after the check
was charged but before the answer arrived; then the browser, or the visitor with "Try again", sends the
same number again and gets the answer of the first run.

Answers are kept in the memory of this process only: never in a file, a database or a log, and only for
the account that asked. A restart forgets them.
"""
import secrets
import threading

# New at every start. The page sees from it that the server restarted and the answers are gone.
SERVER = secrets.token_hex(8)

# Long enough to notice a lost connection and press "Try again" on a bad mobile network. Shorter than the
# 15 quiet minutes after which the host stops the server, so sleeping never takes an answer away early.
KEEP_ANSWER_SECONDS = 10 * 60
# A repeat waits for the first run, and each one that waits holds a server thread, so only a few may.
MAX_WAITING = 3
MAX_WAIT_SECONDS = 5 * 60


class StillRunning(Exception):
    """The first run has not finished and this repeat cannot wait (any longer)."""


class _Check:
    def __init__(self):
        self.finished = threading.Event()
        self.waiting = 0
        self.answer = None
        self.error: Exception | None = None


_checks: dict[tuple, _Check] = {}
_lock = threading.Lock()


def _forget(key: tuple, check: _Check) -> None:
    with _lock:
        if _checks.get(key) is check:
            del _checks[key]


def run_once(key: tuple, run):
    """
    Return (answer, repeated). run() is called only when this key is not running or kept.

    run() returns (answer, charged). Only a charged answer is kept: a check that failed or cost nothing
    is simply done again. Repeats that were waiting get the same answer or the same error.
    """
    with _lock:
        check = _checks.get(key)
        first = check is None
        if first:
            check = _checks[key] = _Check()
        elif not check.finished.is_set():
            if check.waiting >= MAX_WAITING:
                raise StillRunning
            check.waiting += 1

    if not first:
        if not check.finished.wait(MAX_WAIT_SECONDS):
            with _lock:
                check.waiting -= 1
            raise StillRunning
        if check.error:
            raise check.error
        return check.answer, True

    keep = False
    try:
        check.answer, keep = run()
        return check.answer, False
    except Exception as error:
        check.error = error
        raise
    finally:
        if keep:
            timer = threading.Timer(KEEP_ANSWER_SECONDS, _forget, (key, check))
            timer.daemon = True
            timer.start()
        else:
            _forget(key, check)
        check.finished.set()
