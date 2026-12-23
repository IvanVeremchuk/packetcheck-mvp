// Talks to the backend that runs the checks. It can be asleep: our host stops it after a quiet time and
// starts it again on the next request. So a check first waits until the backend answers, and only then
// sends the report. When it never answers, nothing was sent and nothing can be charged.

/**
 * What a visitor reads when a check fails. "retry" says whether trying again makes sense, "lost" that the
 * check may have been charged although no answer came.
 */
export class CheckError extends Error {
  retry: boolean;
  lost: boolean;
  constructor(message: string, retry = true, lost = false) {
    super(message);
    this.retry = retry;
    this.lost = lost;
  }
}

export type Waiting = "starting" | "late" | null;

export const WAITING_TEXT = {
  starting: "Starting the checker. After a quiet time this can take about a minute.",
  late: "Still starting. This takes longer than usual. Nothing has been sent or charged yet.",
};
export const NOT_STARTED = "The checker did not start. Nothing was sent and you were not charged. Please try again.";
export const CONNECTION_LOST =
  "The connection was lost before the answer arrived. The check may have been used: look at the number of checks left before you try again.";
/** Only said when the backend has told us that it keeps answers, so an older one never makes this untrue. */
export const connectionLost = (minutes: number) =>
  minutes > 0
    ? `The connection was lost before the answer arrived. Press Try again within ${minutes} minutes to get the answer to this check. It will not use a second one.`
    : CONNECTION_LOST;
export const SIGNED_OUT = "Your sign-in has ended. You were not charged. Sign in again to start the check.";
export const CHECK_FAILED = "The check failed. You were not charged. Please try again.";

const TIMES = {
  starting: 3_000, // say something after this long
  late: 60_000, // say something else after this long
  giveUp: 120_000,
  pause: 3_000, // between two tries
  awake: 10 * 60_000, // after an answer it stays awake for at least this long (the host waits 15 minutes)
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A check that was sent and has no answer yet: its number, and a fingerprint of what was sent. */
type Unanswered = { number: string; print: string };
const UNANSWERED_KEY = "pc-unanswered-check";

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

async function fingerprint(text: string) {
  // Only on https and localhost. Without it every check simply gets a new number.
  if (!crypto.subtle) return hex(crypto.getRandomValues(new Uint8Array(16)));
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

/** Kept for this tab, so it also survives a reload. The report itself is never written down. */
const unanswered = {
  read(): Unanswered | null {
    try {
      return JSON.parse(sessionStorage.getItem(UNANSWERED_KEY) ?? "null");
    } catch {
      return null;
    }
  },
  write(check: Unanswered | null) {
    try {
      if (check) sessionStorage.setItem(UNANSWERED_KEY, JSON.stringify(check));
      else sessionStorage.removeItem(UNANSWERED_KEY);
    } catch {
      // no storage: the copy in memory still works until a reload
    }
  },
};

async function errorFrom(response: Response) {
  if (response.status === 401) return new CheckError(SIGNED_OUT, false);
  let detail: unknown;
  try {
    detail = (await response.json()).detail;
  } catch {
    // Not from our backend, for example an error page of the host: never show that to a visitor.
  }
  // 400 and 403: the same request would fail again.
  return new CheckError(typeof detail === "string" ? detail : CHECK_FAILED, response.status !== 400 && response.status !== 403);
}

export function createBackend(url: string, times: Partial<typeof TIMES> = {}) {
  const t = { ...TIMES, ...times };
  let answeredAt = -Infinity;
  let running: Promise<boolean> | null = null;
  let repeatMinutes = 0; // how long the backend keeps an answer; an older backend does not say, so 0
  let open: Unanswered | null = null;

  /** A new number for every check, but the old one when the same thing is sent again without an answer. */
  const numberFor = (print: string) => {
    open ??= unanswered.read();
    if (open?.print !== print) open = { number: hex(crypto.getRandomValues(new Uint8Array(16))), print };
    unanswered.write(open);
    return open.number;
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
        repeatMinutes = Number(answer.repeat_minutes) || 0;
        return true;
      } catch {
        return false;
      } finally {
        running = null;
      }
    })();
    return running;
  };

  async function untilAwake(onWait: (waiting: Waiting) => void) {
    if (isAwake()) return true;
    const end = Date.now() + t.giveUp;
    const timers = [setTimeout(onWait, t.starting, "starting"), setTimeout(onWait, t.late, "late")];
    const timeIsUp = new Promise<boolean>((resolve) => timers.push(setTimeout(resolve, t.giveUp, false)));
    try {
      while (Date.now() < end) {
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
    /** Starts the backend early, so it is ready when the visitor asks for a check. Says nothing if it fails. */
    wake() {
      if (!isAwake()) void knock();
    },

    /** Runs one check. Throws a CheckError with a sentence for the visitor. */
    async check(path: string, body: object, getToken: () => Promise<string | null>, onWait: (waiting: Waiting) => void) {
      if (!(await untilAwake(onWait))) throw new CheckError(NOT_STARTED);
      // Asked for only now: a sign-in token lives about a minute, less than the backend may need to start.
      let token: string | null;
      try {
        token = await getToken();
      } catch {
        throw new CheckError(CHECK_FAILED);
      }
      if (!token) throw new CheckError(SIGNED_OUT, false);

      // The backend charges one number once, so a check that is sent twice costs one.
      const number = numberFor(await fingerprint(path + JSON.stringify(body)));
      const lost = () => new CheckError(connectionLost(repeatMinutes), true, true);

      let response: Response;
      try {
        response = await fetch(`${url}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...body, check_id: number }),
        });
      } catch {
        answeredAt = -Infinity;
        throw lost();
      }
      answeredAt = Date.now();
      if (!response.ok) throw await errorFrom(response);
      try {
        const data = await response.json();
        open = null;
        unanswered.write(null);
        return { data, headers: response.headers };
      } catch {
        throw lost();
      }
    },
  };
}

/** One for the whole site, so that all pages share what they know about the backend. */
export const backend = createBackend(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000");
