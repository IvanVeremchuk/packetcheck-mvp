// Talks to the backend that runs the checks. It can be asleep: our host stops it after a quiet time and
// starts it again on the next request. So a check first waits until the backend answers, and only then
// sends the report. When it never answers, nothing was sent and nothing can be charged.

/** What a visitor reads when a check fails. "retry" says whether trying again makes sense. */
export class CheckError extends Error {
  retry: boolean;
  constructor(message: string, retry = true) {
    super(message);
    this.retry = retry;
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

  async function untilAwake(onWait: (waiting: Waiting) => void) {
    if (isAwake()) return true;
    const end = Date.now() + t.giveUp;
    const timers = [setTimeout(onWait, t.starting, "starting"), setTimeout(onWait, t.late, "late")];
    try {
      while (Date.now() < end) {
        if (await Promise.race([knock(), sleep(end - Date.now()).then(() => false)])) return true;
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
    async check(path: string, body: unknown, getToken: () => Promise<string | null>, onWait: (waiting: Waiting) => void) {
      if (!(await untilAwake(onWait))) throw new CheckError(NOT_STARTED);
      // Asked for only now: a sign-in token lives about a minute, less than the backend may need to start.
      let token: string | null;
      try {
        token = await getToken();
      } catch {
        throw new CheckError(CHECK_FAILED);
      }
      if (!token) throw new CheckError(SIGNED_OUT, false);

      let response: Response;
      try {
        response = await fetch(`${url}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
      } catch {
        answeredAt = -Infinity;
        throw new CheckError(CONNECTION_LOST);
      }
      answeredAt = Date.now();
      if (!response.ok) throw await errorFrom(response);
      try {
        return { data: await response.json(), headers: response.headers };
      } catch {
        throw new CheckError(CONNECTION_LOST);
      }
    },
  };
}

/** One for the whole site, so that all pages share what they know about the backend. */
export const backend = createBackend(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000");
