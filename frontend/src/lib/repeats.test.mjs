// Check numbers and the "checks left" line after a lost connection. A local server plays the backend.
import assert from "node:assert/strict";
import http from "node:http";
import { beforeEach, mock, test } from "node:test";
import { ANSWER_GONE, CONNECTION_LOST, connectionLost, createBackend, NOT_STARTED, SIGNED_OUT } from "./backend.ts";
import { within } from "./within.test-helper.mjs";
import { checksLeft, countAgain } from "./credits.ts";

// This tab's storage.
const stored = new Map();
Object.defineProperty(globalThis, "sessionStorage", {
  configurable: true,
  value: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: (key) => stored.delete(key),
  },
});
beforeEach(() => stored.clear());

/** replies: for each POST "ok", "cut" (no answer) or a status code. The last one is used for all later ones. */
async function run(replies, play, { repeatMinutes = 10 } = {}) {
  const bodies = [];
  const state = { server: "run-1", asleep: false };
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (part) => (body += part));
    request.on("end", () => {
      response.setHeader("Connection", "close");
      if (state.asleep) return request.socket.destroy();
      if (request.method === "GET") {
        return response.end(JSON.stringify({ message: "running", ...(repeatMinutes ? { repeat_minutes: repeatMinutes, server: state.server } : {}) }));
      }
      bodies.push(JSON.parse(body));
      const reply = replies[Math.min(bodies.length, replies.length) - 1];
      if (reply === "cut") return request.socket.destroy();
      if (reply !== "ok") response.statusCode = reply;
      response.end(reply === "ok" ? '{"ok":true}' : '{"detail":"no"}');
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const page = () => {
    const backend = createBackend(`http://127.0.0.1:${server.address().port}`, { pause: 10, giveUp: 200 });
    return (text = "report A", path = "/scan", { token = async () => "token", left } = {}) =>
      backend.check(path, { report_text: text }, token, () => {}, left);
  };
  try {
    await within(5_000, play({ page, bodies, state, numbers: () => bodies.map((body) => body.check_id) }));
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("every check has its own random number, also for the same report", () =>
  run(["ok"], async ({ page, numbers }) => {
    const check = page();
    for (let n = 0; n < 3; n++) await check();
    assert.equal(new Set(numbers()).size, 3);
    for (const number of numbers()) assert.match(number, /^[0-9a-f]{32}$/);
  }));

test("after a lost connection the same number is sent again, until the answer is there", () =>
  run(["cut", "cut", "ok"], async ({ page, bodies, numbers }) => {
    const check = page();
    const lost = { message: connectionLost(10), retry: true, lost: true };
    await assert.rejects(check(), lost);
    await assert.rejects(check(), lost);
    await check();
    assert.equal(new Set(numbers()).size, 1);
    assert.equal(bodies[2].report_text, "report A");
    await check();
    assert.notEqual(numbers()[3], numbers()[2]);
  }));

test("the number survives a reload of the page and an ended sign-in", () =>
  run(["cut", 401, "ok"], async ({ page, numbers }) => {
    await assert.rejects(page()());
    await assert.rejects(page()());
    await page()();
    assert.equal(new Set(numbers()).size, 1);
    assert.equal(stored.size, 0);
  }));

test("another report or the other kind of check gets a new number", () =>
  run(["cut"], async ({ page, numbers }) => {
    const check = page();
    await assert.rejects(check("report A"));
    await assert.rejects(check("report B"));
    await assert.rejects(check("report B", "/analyze"));
    assert.equal(new Set(numbers()).size, 3);
  }));

test("the report is never written to the tab's storage", () =>
  run(["cut"], async ({ page }) => {
    await assert.rejects(page()("SECRET-REPORT"));
    assert.equal(stored.size, 1);
    assert.deepEqual(Object.keys(JSON.parse([...stored.values()][0])).sort(), ["at", "number", "print", "server"]);
    assert.ok(!JSON.stringify([...stored]).includes("SECRET-REPORT"));
  }));

test("an older backend keeps no answers, so nothing is promised", () =>
  run(["cut"], async ({ page }) => {
    await assert.rejects(page()(), { message: CONNECTION_LOST, lost: true });
  }, { repeatMinutes: 0 }));

test("after a restart nothing is sent until the visitor asks for a new check", () =>
  run(["cut", "ok"], async ({ page, numbers, state }) => {
    const check = page();
    await assert.rejects(check());
    state.server = "run-2";
    await assert.rejects(check(), { message: ANSWER_GONE, retry: true, lost: true });
    assert.equal(numbers().length, 1);
    await check();
    assert.equal(new Set(numbers()).size, 2);
  }));

test("the same when the answer is no longer kept", () =>
  run(["cut", "ok"], async ({ page, numbers }) => {
    const check = page();
    const now = Date.now();
    await assert.rejects(check());
    mock.method(Date, "now", () => now + 11 * 60_000);
    try {
      await assert.rejects(check(), { message: ANSWER_GONE });
    } finally {
      mock.restoreAll();
    }
    assert.equal(numbers().length, 1);
  }));

test("a second try says nothing about the charge of the first", () =>
  run(["cut", 401, "ok"], async ({ page, state }) => {
    const check = page();
    await assert.rejects(check());
    for (const error of [
      await check().catch((e) => e), // 401
      await check("report A", "/scan", { token: async () => null }).catch((e) => e),
      await check("report A", "/scan", { token: async () => { throw new Error("offline"); } }).catch((e) => e),
      await ((state.asleep = true), check().catch((e) => e)),
    ]) {
      assert.ok(error.message.length > 20);
      assert.doesNotMatch(error.message, /not charged/);
    }
    assert.match(SIGNED_OUT + NOT_STARTED, /not charged.*not charged/);
  }));

test("leaving the page while the check runs: the same report gets the answer later, with the same number", () =>
  run(["ok"], async ({ page, numbers }) => {
    const check = page();
    const left = new AbortController();
    const running = check("report A", "/scan", { left: left.signal, token: async () => (setTimeout(() => left.abort(), 0), "token") });
    await running;
    assert.ok(left.signal.aborted);
    await check();
    assert.equal(new Set(numbers()).size, 1);
    await check();
    assert.equal(new Set(numbers()).size, 2);
  }));

test("a check that surely cost nothing is forgotten, one that may still run is not", () =>
  run([502, "ok"], async ({ page, numbers }) => {
    const check = page();
    await assert.rejects(check());
    assert.equal(stored.size, 0);
    await check();
    assert.equal(new Set(numbers()).size, 2);
  }).then(() => run([409, "ok"], async ({ page, numbers }) => {
    const check = page();
    await assert.rejects(check());
    await check();
    assert.equal(new Set(numbers()).size, 1);
  })));

test("an error of the backend is not called a lost connection", () =>
  run([502], async ({ page }) => {
    await assert.rejects(page()(), { message: "no", lost: false });
  }));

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
  await countAgain({ monthly_left: 2, credits: 0 }, async () => {
    const reading = readings[Math.min(reads++, readings.length - 1)];
    if (reading instanceof Error) throw reading;
    return reading;
  }, (left) => shown.push(left.monthly_left), () => reads >= stopAfter, 0);
  return { shown, reads };
};

test("looks until the lost check is counted, through failed readings", async () => {
  assert.deepEqual(await count([account(1), new Error("offline"), account(1), account(2)]), { shown: [2, 2, 1], reads: 4 });
});

test("stops looking after a while, and at once when a new check starts", async () => {
  assert.equal((await count([account(1)])).reads, 10);
  assert.deepEqual(await count([account(1)], 2), { shown: [2], reads: 2 });
});
