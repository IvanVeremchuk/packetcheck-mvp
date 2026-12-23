// Lost answers: what is sent again, and the "checks left" line. Nothing here uses the network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONNECTION_LOST, createBackend, LeftPage, openChecks, SIGNED_OUT, START_NEW, TRY_AGAIN } from "./backend.ts";
import { checksLeft, countAgain } from "./credits.ts";

const stored = new Map(); // this tab's storage
Object.defineProperty(globalThis, "sessionStorage", {
  configurable: true,
  value: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
});
const SCAN = "/scan", LOG = "/analyze";
const other = (path) => (path === SCAN ? LOG : SCAN);

/** A backend with the rules of backend/repeats.py, a visitor who presses the button, and ways to break things. */
function world() {
  const kept = new Map(), sent = [], charged = { [SCAN]: 0, [LOG]: 0 };
  const now = { trouble: null, old: false }; // trouble: what happens to the next requests
  const reply = (status, body) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

  const run = (path) => {
    charged[path] += 1;
    return path === SCAN ? { headline: `scan ${charged[path]}` } : [{ ip: `log ${charged[path]}` }];
  };
  const answer = (path, { check_id, repeat, report_text, log_text }) => {
    if (now.old) return report_text || log_text ? reply(200, run(path)) : path === SCAN ? reply(400, { detail: "empty" }) : reply(200, []);
    const key = path + check_id;
    if (!kept.has(key)) {
      if (repeat) return reply(404, { detail: "unknown" });
      kept.set(key, run(path));
    }
    return reply(200, kept.get(key));
  };
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (now.trouble === "asleep") throw new TypeError("no answer");
    if (path === "/") return reply(200, { message: "running" });
    const body = JSON.parse(options.body);
    sent.push({ path, ...body });
    if (now.trouble === "never arrived") throw new TypeError("cut");
    if (now.trouble === "refused") return reply(401, { detail: "expired" });
    if (now.trouble === "host error") return reply(502, "<html>");
    const result = answer(path, body);
    if (now.trouble === "answer lost") throw new TypeError("cut");
    if (now.trouble === "half an answer") return reply(200, '{"half');
    if (now.trouble === "page left") now.page.abort();
    return result;
  };

  let backend;
  const load = (giveUp = 5000) => (backend = createBackend("http://backend.test", { giveUp, pause: 1 }));
  load();
  const button = { [SCAN]: "first", [LOG]: "first" };
  const press = async (path) => {
    now.page = new AbortController();
    const token = async () => (now.trouble === "signed out" ? null : "token");
    const body = path === SCAN ? { report_text: "PRIVATE" } : { log_text: "PRIVATE" };
    const result = await backend.check(path, body, token, () => {}, now.page.signal).catch((error) => error);
    button[path] = openChecks()[path] ? TRY_AGAIN : result instanceof Error ? result.button : "answered";
    return result;
  };
  const during = async (trouble, path) => {
    now.trouble = trouble;
    if (trouble === "asleep") load(0); // gives up at once: no test may depend on how busy the computer is
    const result = await press(path);
    now.trouble = null;
    if (trouble === "asleep") load();
    return result;
  };
  return { now, kept, sent, charged, button, press, during, load };
}

/** What can happen before the visitor presses "Try again" once more. */
const EVENTS = {
  "nothing": (w, path) => w.press(path),
  "a check of the other kind in between": async (w, path) => { await w.press(other(path)); return w.press(path); },
  "one of the other kind that is lost too": async (w, path) => { await w.during("answer lost", other(path)); return w.press(path); },
  "too long ago, or the server restarted": (w, path) => { w.kept.clear(); return w.press(path); },
  "the page is loaded again": (w, path) => { w.load(); return w.press(path); },
  "an older backend is back": (w, path) => { w.now.old = true; return w.press(path); },
  ...Object.fromEntries(["never arrived", "answer lost", "half an answer", "host error", "refused", "signed out", "asleep", "page left"]
    .map((trouble) => [trouble, (w, path) => w.during(trouble, path)])),
};
const LOSSES = ["never arrived", "answer lost", "half an answer", "host error", "page left"];

test("no way leads to a second charge without a press on a button that says so", async () => {
  const names = Object.keys(EVENTS);
  const ways = [[], ...names.map((a) => [a]), ...names.flatMap((a) => names.map((b) => [a, b])),
    ...names.flatMap((a) => names.flatMap((b) => names.map((c) => [a, b, c])))];
  let tried = 0;
  for (const path of [SCAN, LOG]) for (const loss of LOSSES) for (const way of ways) {
    stored.clear();
    const w = world(), story = `${path}, ${[loss, ...way].join(" > ")}`;
    await w.during(loss, path);
    const number = openChecks()[path]?.number;
    assert.ok(number, story);
    for (const event of [...way, "nothing"]) if (w.button[path] === TRY_AGAIN) await EVENTS[event](w, path);

    const mine = () => w.sent.filter((request) => request.path === path);
    assert.ok(["answered", START_NEW].includes(w.button[path]), `${story}: ends with "${w.button[path]}"`);
    assert.ok(w.charged[path] <= 1, `${story}: charged ${w.charged[path]} times`);
    assert.ok(mine().every((request) => request.check_id === number), `${story}: the number changed`);
    assert.ok(mine().slice(1).every((request) => request.repeat && !request.report_text && !request.log_text), story);
    if (w.button[path] === START_NEW) {
      const before = w.charged[path];
      await w.press(path); // the button said "uses 1"
      assert.equal(w.charged[path], before + 1, story);
      assert.notEqual(mine().at(-1).check_id, number, story);
    }
    tried++;
  }
  assert.equal(tried, 2 * LOSSES.length * (1 + 14 + 14 ** 2 + 14 ** 3));
});

test("without trouble every press is a new check, and nothing private is stored", async () => {
  stored.clear();
  const w = world();
  for (let n = 0; n < 3; n++) await w.press(SCAN);
  assert.equal(w.charged[SCAN], 3);
  assert.equal(new Set(w.sent.map((request) => request.check_id)).size, 3);
  assert.match(w.sent[0].check_id, /^[0-9a-f]{32}$/);
  assert.ok(w.sent.every((request) => !request.repeat));
  assert.equal((await w.during("answer lost", SCAN)).message, CONNECTION_LOST);
  assert.deepEqual(Object.keys(openChecks()[SCAN]).sort(), ["at", "number"]);
  assert.ok(!JSON.stringify([...stored]).includes("PRIVATE"));
});

test("an ended sign-in and a page that is left are told apart", async () => {
  stored.clear();
  const w = world();
  assert.equal((await w.during("signed out", SCAN)).message, SIGNED_OUT);
  assert.equal(openChecks()[SCAN], undefined); // nothing was sent
  w.now.trouble = "asleep";
  const waiting = w.press(SCAN);
  w.now.page.abort();
  assert.ok((await waiting) instanceof LeftPage);
  assert.equal(w.sent.length, 0);
});

// ---- the "checks left" line

const month = new Date().toISOString().slice(0, 7);
const account = (count, more = {}) => ({ analyses_month: month, analyses_count: count, ...more });

test("checks left from the account", () => {
  assert.deepEqual(checksLeft({}), { monthly_left: 3, credits: 0 });
  assert.deepEqual(checksLeft(account(1, { packs: { a: 10 }, credits_used: 4 })), { monthly_left: 2, credits: 6 });
  assert.deepEqual(checksLeft(account(9)), { monthly_left: 0, credits: 0 });
  assert.deepEqual(checksLeft(account(9, { plan: "pro" })), { monthly_left: 141, credits: 0 });
  assert.deepEqual(checksLeft({ analyses_month: "2000-01", analyses_count: 3 }), { monthly_left: 3, credits: 0 });
});

const count = async (readings, stopAfter = Infinity) => {
  const shown = [];
  let reads = 0;
  const read = async () => {
    const reading = readings[Math.min(reads++, readings.length - 1)];
    if (reading instanceof Error) throw reading;
    return reading;
  };
  await countAgain(read, (left) => shown.push(left.monthly_left), { monthly_left: 2, credits: 0 }, () => reads >= stopAfter, 0);
  return { shown, reads };
};

test("looks until the lost check is counted, through failed readings", async () => {
  assert.deepEqual(await count([account(1), new Error("offline"), account(1), account(2)]), { shown: [2, 2, 1], reads: 4 });
});

test("stops looking after a while, and at once when a new check starts", async () => {
  assert.equal((await count([account(1)])).reads, 10);
  assert.deepEqual(await count([account(1)], 2), { shown: [2], reads: 2 });
});
