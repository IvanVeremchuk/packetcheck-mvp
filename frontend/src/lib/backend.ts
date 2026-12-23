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
  late: "Still starting. This takes longer than usual, but we keep trying.",
};
export const NOT_STARTED = "The checker did not start. Nothing was sent and you were not charged. Please try again.";
export const CONNECTION_LOST =
  "The connection was lost before the answer arrived. The check may have been used: look at the number of checks left before you try again.";
/** Only said when the backend has told us that it keeps answers, so an older one never makes this untrue. */
export const connectionLost = (minutes: number) =>
  minutes > 0
    ? `The connection was lost before the answer arrived. Press Try again within ${minutes} minutes to get the answer to this check. It will not use a second one.`
    : CONNECTION_LOST;
export const ANSWER_GONE =
  "The answer to your last check is gone: the checker restarted or it was too long ago. That check may have been used. Look at the number of checks left, then press Try again to start a new check.";
export const SIGNED_OUT = "Your sign-in has ended. You were not charged. Sign in again to start the check.";
export const NOT_SENT = "The check could not start. Nothing was sent and you were not charged. Please try again.";
/** The first try may have been charged, so a second try promises nothing about that. */
const onRepeat = (text: string) =>
  text.replace("Nothing was sent and you were not charged.", "Nothing was sent this time.").replace(" You were not charged.", "");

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

/**
 * A check that was sent and has no answer on screen yet: its number, a fingerprint of what was sent, which run
 * of the backend got it ("" for an older backend) and when.
 */
type Unanswered = { number: string; print: string; server: string; at: number };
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

/** The reason our backend gives; it always gives one before a charge. Null for an error page of the host. */
async function reasonFrom(response: Response) {
  try {
    const { detail } = await response.json();
    return typeof detail === "string" ? detail : null;
  } catch {
    return null;
  }
}

export function createBackend(url: string, times: Partial<typeof TIMES> = {}) {
  const t = { ...TIMES, ...times };
  let answeredAt = -Infinity;
  let running: Promise<boolean> | null = null;
  let repeatMinutes = 0; // how long the backend keeps an answer; an older backend does not say, so 0
  let server = "";
  let open: Unanswered | null = null;

  const remember = (check: Unanswered | null) => {
    open = check;
    unanswered.write(check);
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
        server = String(answer.server ?? "");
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
    /** Starts the backend early, so it is ready when the visitor asks for a check. Says nothing if it fails. */
    wake() {
      if (!isAwake()) void knock();
    },

    /**
     * Runs one check. Throws a CheckError with a sentence for the visitor, or LeftPage when "left" says that
     * the page was closed before anything was sent.
     */
    async check(
      path: string,
      body: object,
      getToken: () => Promise<string | null>,
      onWait: (waiting: Waiting) => void,
      left?: AbortSignal,
    ) {
      // The same thing again while its answer never came: this is the same check, with the same number.
      const print = await fingerprint(path + JSON.stringify(body));
      open ??= unanswered.read();
      const before = open?.print === print ? open : null;
      const failed = (text: string, retry = true) => new CheckError(before ? onRepeat(text) : text, retry);

      if (before) answeredAt = -Infinity; // ask again which run of the backend this is
      const awake = await untilAwake(onWait, left);
      if (left?.aborted) throw new LeftPage();
      if (!awake) throw failed(NOT_STARTED);
      if (before && (before.server !== server || (repeatMinutes > 0 && Date.now() - before.at > repeatMinutes * 60_000))) {
        // Sending it now could charge a second time, so the visitor decides.
        remember(null);
        throw new CheckError(ANSWER_GONE, true, true);
      }

      // Asked for only now: a sign-in token lives about a minute, less than the backend may need to start.
      let token: string | null;
      try {
        token = await getToken();
      } catch {
        throw failed(NOT_SENT);
      }
      if (left?.aborted) throw new LeftPage();
      if (!token) throw failed(SIGNED_OUT, false);

      // The backend charges one number once, so a check that is sent twice costs one.
      const sent = { number: before?.number ?? hex(crypto.getRandomValues(new Uint8Array(16))), print, server };
      const stillOpen = () => remember({ ...sent, at: Date.now() });
      const lost = () => {
        stillOpen();
        answeredAt = -Infinity;
        return new CheckError(connectionLost(repeatMinutes), true, true);
      };
      stillOpen();

      let response: Response;
      try {
        response = await fetch(`${url}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...body, check_id: sent.number }),
        });
      } catch {
        throw lost();
      }
      if (!response.ok) {
        const reason = await reasonFrom(response);
        // Without a reason from our backend nobody knows whether it was charged.
        if (reason === null) throw lost();
        answeredAt = Date.now();
        if (response.status === 401) throw failed(SIGNED_OUT, false);
        // Every other reason means that this number was not charged, except 409: it can still be running.
        if (response.status !== 409) remember(null);
        // 400 and 403: the same request would fail again.
        throw new CheckError(reason, response.status !== 400 && response.status !== 403);
      }
      let data;
      try {
        data = await response.json();
      } catch {
        throw lost();
      }
      answeredAt = Date.now();
      // Nobody saw the answer when the page was left meanwhile: the same check can still get it.
      if (left?.aborted) stillOpen();
      else remember(null);
      return { data, headers: response.headers };
    },
  };
}

/** One for the whole site, so that all pages share what they know about the backend. */
export const backend = createBackend(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000");
