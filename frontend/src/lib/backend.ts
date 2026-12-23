// Talks to the backend that runs the checks. It can be asleep: our host stops it after a quiet time and
// starts it again on the next request. So a check first waits until the backend answers, and only then
// sends the report. When it never answers, nothing was sent and nothing can be charged.

import { PRICE_TEXT } from "./payments.ts";

export type Waiting = "starting" | "late" | null;

export const WAITING_TEXT = {
  starting: "Starting the checker. After a quiet time this can take about a minute.",
  late: "Still starting. This takes longer than usual, but we keep trying.",
};
export const NOT_STARTED = "The checker did not start. Nothing was sent, so this try used no check. Please try again.";
export const NOT_SENT = "The check could not start. Nothing was sent, so this try used no check. Please try again.";
export const SIGNED_OUT = "Your sign-in has ended. Sign in again to go on.";
export const CONNECTION_LOST =
  "The connection was lost before the answer arrived. The check may have been used. Press Try again to ask for its answer: that never uses another check.";
export const NO_ANSWER =
  "There is no answer for that check any more. It may have been used: look at the number of checks left.";
export const TRY_AGAIN = "Try again";
export const START_NEW = "Start a new check (uses\u00a01)";

/** What a visitor reads when a check fails, and what the button says then (nothing: its usual text). */
export class CheckError extends Error {
  button?: string;
  constructor(message: string, button?: string) {
    super(message);
    this.button = button;
  }
}

/** The visitor left the page before anything was sent. Nobody sees this. */
export class LeftPage extends Error {}

export const TIMES = {
  starting: 3_000, // say something after this long
  late: 60_000, // say something else after this long
  giveUp: 120_000,
  pause: 3_000, // between two tries
  awake: 10 * 60_000, // after an answer it stays awake for at least this long (the host waits 15 minutes)
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The checks that were sent and have no answer yet, one for each kind: the number and the time of the press. */
export type OpenChecks = { [path: string]: { number: string; at: number } | undefined };
const OPEN_KEY = "pc-open-checks";

const randomNumber = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

export function createBackend(url: string, times: Partial<typeof TIMES> = {}) {
  const t = { ...TIMES, ...times };
  let answeredAt = -Infinity;
  let running: Promise<boolean> | null = null;
  // Read from the tab's storage once, so that open checks survive a reload. After that this page's own memory
  // counts: some browsers read the storage but do not write it.
  let checks: OpenChecks | null = null;
  let stored = true;

  const save = () => {
    try {
      sessionStorage.setItem(OPEN_KEY, JSON.stringify(checks));
      stored = true;
    } catch {
      stored = false;
    }
  };

  /** As long as a check is open, a press only asks for its answer. */
  function openChecks(): OpenChecks {
    if (!checks) {
      try {
        checks = JSON.parse(sessionStorage.getItem(OPEN_KEY) ?? "{}");
      } catch {
        // no storage
      }
      checks ??= {};
      save();
    }
    return checks;
  }

  const setOpen = (path: string, check: OpenChecks[string]) => {
    checks = { ...openChecks(), [path]: check };
    save();
  };

  const isAwake = () => Date.now() - answeredAt < t.awake;

  /** One light request for the public health page: no sign-in, no cookies, no page address. */
  const knock = () => {
    running ??= (async () => {
      try {
        const response = await fetch(`${url}/`, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
          signal: AbortSignal.timeout(t.giveUp),
        });
        // The host can answer with its own page while it starts the backend; only ours has a message.
        const answer = await response.json();
        if (!response.ok || typeof answer?.message !== "string") return false;
        answeredAt = Date.now();
        return true;
      } catch {
        return false;
      } finally {
        running = null;
      }
    })();
    return running;
  };

  async function untilAwake(onWait: (waiting: Waiting) => void, left?: AbortSignal) {
    if (isAwake()) return true;
    const end = Date.now() + t.giveUp;
    const timers = [setTimeout(onWait, t.starting, "starting"), setTimeout(onWait, t.late, "late")];
    const timeIsUp = new Promise<boolean>((resolve) => timers.push(setTimeout(resolve, t.giveUp, false)));
    try {
      while (Date.now() < end && !left?.aborted) {
        if (await Promise.race([knock(), timeIsUp])) return true;
        await sleep(Math.min(t.pause, Math.max(end - Date.now(), 0)));
      }
      return false;
    } finally {
      timers.forEach(clearTimeout);
      onWait(null);
    }
  }

  return {
    openChecks,
    /** False when a reload forgets the open checks. Then nobody knows if a check is still open. */
    remembers() {
      openChecks();
      return stored;
    },

    /** Starts the backend early, so it is ready when the visitor asks for a check. Says nothing if it fails. */
    wake() {
      if (!isAwake()) void knock();
    },

    /**
     * Runs one check, or only asks for the answer when a check of this kind is open. The backend never runs
     * or charges anything for such a repeat. Throws a CheckError with a sentence for the visitor, or LeftPage
     * when "left" says that the page was closed before anything was sent.
     */
    async check(
      path: string,
      body: object,
      getToken: () => Promise<string | null>,
      onWait: (waiting: Waiting) => void,
      left?: AbortSignal,
    ) {
      const open = openChecks()[path];
      const check = open ?? { number: randomNumber(), at: Date.now() };
      const awake = await untilAwake(onWait, left);
      if (left?.aborted) throw new LeftPage();
      if (!awake) throw new CheckError(NOT_STARTED, TRY_AGAIN);
      // Asked for only now: a sign-in token lives about a minute, less than the backend may need to start.
      const token = await getToken().catch(() => undefined);
      if (left?.aborted) throw new LeftPage();
      if (token === undefined) throw new CheckError(NOT_SENT, TRY_AGAIN);
      if (!token) throw new CheckError(SIGNED_OUT);

      setOpen(path, check);
      let response: Response, answer;
      try {
        response = await fetch(`${url}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          // Without a text even an older backend, which does not know "repeat", has nothing to run.
          body: JSON.stringify({ ...(open ? { report_text: "", log_text: "", repeat: true } : body), check_id: check.number }),
        });
        answer = await response.json();
        // Our backend always gives a reason. This is an error page of the host, or the backend broke down.
        if (!response.ok && typeof answer?.detail !== "string") throw new Error();
      } catch {
        answeredAt = -Infinity;
        throw new CheckError(CONNECTION_LOST, TRY_AGAIN);
      }
      answeredAt = Date.now();
      if (response.status === 401) throw new CheckError(SIGNED_OUT);
      if (response.status === 425) throw new CheckError(answer.detail, TRY_AGAIN); // still running

      // Nobody sees the answer when the page was left meanwhile: then the check stays open.
      if (!left?.aborted) setOpen(path, undefined);
      // An older backend answers a repeat with an error or an empty list.
      if (open && (!response.ok || answer.length === 0)) throw new CheckError(NO_ANSWER, START_NEW);
      // The backend says only that the month's checks are used up. If more can be bought is decided on this side.
      if (response.status === 403) throw new CheckError(`${answer.detail} ${PRICE_TEXT.usedUp}`);
      // 400: the same request would fail again. 409: the check that is running may be this visitor's own.
      if (!response.ok) throw new CheckError(answer.detail, [400, 409].includes(response.status) ? undefined : TRY_AGAIN);
      return { data: answer, headers: response.headers, askedAt: open?.at };
    },
  };
}

/** One for the whole site, so that all pages share what they know about the backend. */
export const backend = createBackend(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000");
