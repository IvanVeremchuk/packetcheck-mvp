// A real local server plays the backend. Times are 20 times shorter than on the site:
// "after 3 seconds" is 150 ms here, "give up after 120 seconds" is 6,000 ms.
import assert from "node:assert/strict";
import http from "node:http";
import { before, beforeEach, mock, test } from "node:test";
import { CONNECTION_LOST, createBackend, LeftPage, NOT_SENT, NOT_STARTED, SIGNED_OUT, TIMES as REAL, TRY_AGAIN, WAITING_TEXT } from "./backend.ts";
import { NOT_FOR_SALE } from "./payments.ts";
import { within } from "./within.test-helper.mjs";

const SECOND = 50;
const TIMES = { starting: 3 * SECOND, late: 60 * SECOND, giveUp: 120 * SECOND, pause: 3 * SECOND, awake: 600 * SECOND };

beforeEach(() => globalThis.sessionStorage?.clear()); // newer Node versions have one

// The first requests of a Node process are slow; that must not count as waiting for the backend.
before(async () => {
  const server = http.createServer((_, response) => response.end("{}"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  for (let n = 0; n < 3; n++) await (await fetch(`http://127.0.0.1:${server.address().port}`)).json();
  server.closeAllConnections();
  server.close();
});

/** sleeps: seconds until it is awake. holds: whether it keeps early requests waiting or refuses them. */
async function run({ sleeps = 0, holds = true, answer } = {}, play) {
  const awakeAt = Date.now() + sleeps * SECOND;
  const seen = [];
  const server = http.createServer((request, response) => {
    response.setHeader("Connection", "close"); // Node's fetch can wait half a second to use a connection again
    let body = "";
    request.on("data", (part) => (body += part));
    request.on("end", () => {
      seen.push({ method: request.method, url: request.url, headers: request.headers, body });
      const reply = () => {
        if (request.method === "GET") return response.end('{"message":"PacketCheck API is running"}');
        if (answer) return answer(request, response);
        response.setHeader("X-Usage", '{"monthly_left":2}');
        response.end('{"ok":true}');
      };
      const left = awakeAt - Date.now();
      if (left <= 0) return reply();
      if (!holds) {
        response.statusCode = 503;
        return response.end("<html>Starting</html>");
      }
      if (Number.isFinite(left)) setTimeout(reply, left);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const waits = [];
  let tokens = 0;
  const backend = createBackend(`http://127.0.0.1:${server.address().port}`, TIMES);
  const check = (getToken = async () => `token-${++tokens}`, left) =>
    backend.check("/scan", { report_text: "private report" }, getToken, (waiting) => waits.push(waiting), left);
  try {
    await within(14_000, play({ backend, check, waits, seen, posts: () => seen.filter((r) => r.method === "POST") }));
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

for (const holds of [true, false]) {
  for (const [sleeps, waits] of [[0, [null]], [5, ["starting", null]], [30, ["starting", null]], [90, ["starting", "late", null]]]) {
    test(`awake after ${sleeps} s, early requests ${holds ? "held" : "refused"}: one check, sent once`, () =>
      run({ sleeps, holds }, async ({ check, waits: seenWaits, posts }) => {
        const { data, headers } = await check();
        assert.deepEqual(data, { ok: true });
        assert.equal(headers.get("X-Usage"), '{"monthly_left":2}');
        assert.deepEqual(seenWaits, waits);
        assert.equal(posts().length, 1);
      }));
  }

  test(`never awake, early requests ${holds ? "held" : "refused"}: nothing is sent, so nothing can be charged`, () =>
    run({ sleeps: Infinity, holds }, async ({ check, waits, posts, seen }) => {
      let tokens = 0;
      await assert.rejects(check(async () => `t${++tokens}`), { message: NOT_STARTED, button: TRY_AGAIN });
      assert.deepEqual(waits, ["starting", "late", null]);
      assert.equal(posts().length, 0);
      assert.equal(tokens, 0);
      assert.ok(seen.every((request) => !request.body && !request.headers.authorization));
    }));
}

test("the sign-in token is asked for only when the backend is awake", () =>
  run({ sleeps: 30 }, async ({ check }) => {
    const start = Date.now();
    let askedAfter;
    await check(async () => {
      askedAfter = Date.now() - start;
      return "token";
    });
    assert.ok(askedAfter >= 29 * SECOND, `asked after ${askedAfter} ms`);
  }));

test("waking sends one light request without personal data, however often it is asked", () =>
  run({ sleeps: 5 }, async ({ backend, check, seen, waits }) => {
    for (let n = 0; n < 5; n++) backend.wake();
    await new Promise((resolve) => setTimeout(resolve, 10 * SECOND));
    for (let n = 0; n < 5; n++) backend.wake();
    assert.equal(seen.length, 1);
    const [{ method, url, headers, body }] = seen;
    assert.deepEqual([method, url, body], ["GET", "/", ""]);
    for (const name of ["authorization", "cookie", "referer"]) assert.equal(headers[name], undefined);
    await check();
    assert.equal(seen.length, 2);
    assert.deepEqual(waits, []);
  }));

const fails = (answer, expected) => run({ answer }, async ({ check, posts }) => {
  await assert.rejects(check(), expected);
  assert.equal(posts().length, 1); // never repeated by itself: the first one may have been charged
});

test("an error of the backend is shown as it is written", () =>
  fails((_, r) => { r.statusCode = 502; r.end('{"detail":"AI check failed, you were not charged: x"}'); },
    { message: "AI check failed, you were not charged: x", button: TRY_AGAIN }));

test("an error page of the host is not shown, and does not promise that nothing was charged", async () => {
  const lost = { message: CONNECTION_LOST, button: TRY_AGAIN };
  await fails((_, r) => { r.statusCode = 502; r.end("<html>Bad gateway</html>"); }, lost);
  await fails((_, r) => { r.statusCode = 500; r.end("Internal Server Error"); }, lost);
});

test("no sign-in token to be had: nothing is sent", () =>
  run({}, async ({ check, posts }) => {
    await assert.rejects(check(async () => { throw new Error("offline"); }), { message: NOT_SENT, button: TRY_AGAIN });
    assert.equal(posts().length, 0);
  }));

for (const holds of [true, false]) {
  test(`leaving the page while it waits (early requests ${holds ? "held" : "refused"}) sends nothing`, () =>
    run({ sleeps: 10, holds }, async ({ check, posts }) => {
      const page = new AbortController();
      setTimeout(() => page.abort(), 5 * SECOND);
      await assert.rejects(check(undefined, page.signal), LeftPage);
      await new Promise((resolve) => setTimeout(resolve, 12 * SECOND));
      assert.equal(posts().length, 0);
      assert.deepEqual((await check()).data, { ok: true }); // back on the page
      assert.equal(posts().length, 1);
    }));
}

test("leaving the page while the sign-in token is fetched sends nothing", () =>
  run({}, async ({ check, posts }) => {
    const page = new AbortController();
    await assert.rejects(check(async () => { page.abort(); return "token"; }, page.signal), LeftPage);
    assert.equal(posts().length, 0);
  }));

test("the real waiting times are the ones the sentences speak of", async () => {
  assert.match(WAITING_TEXT.starting, /about a minute/);
  assert.ok(REAL.awake < 15 * 60_000, "the host stops the backend after 15 quiet minutes");
  const realFetch = globalThis.fetch;
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let knocks = 0;
  globalThis.fetch = async () => {
    knocks++;
    throw new TypeError("offline");
  };
  try {
    const seen = [];
    let second = 0;
    const result = createBackend("http://backend.test")
      .check("/scan", {}, async () => "token", (waiting) => seen.push([second, waiting]))
      .then(() => "answer", (error) => error.message);
    for (let n = 0; n < 5; n++) await turn();
    while (second < 130) {
      second++;
      mock.timers.tick(1000);
      for (let n = 0; n < 5; n++) await turn();
    }
    assert.deepEqual(seen, [[3, "starting"], [60, "late"], [120, null]]);
    assert.equal(await Promise.race([result, turn()]), NOT_STARTED);
    assert.ok(knocks >= 38 && knocks <= 42, `asked ${knocks} times`); // every 3 seconds
  } finally {
    mock.timers.reset();
    globalThis.fetch = realFetch;
  }
});

test("no checks left: no button to try again", () =>
  fails((_, r) => { r.statusCode = 403; r.end('{"detail":"You\'ve used this month\'s 3 AI checks."}'); },
    { button: undefined, message: `You've used this month's 3 AI checks. ${NOT_FOR_SALE}` }));

test("an ended sign-in is said in plain words", () =>
  fails((_, r) => { r.statusCode = 401; r.end('{"detail":"Invalid or expired token"}'); }, { message: SIGNED_OUT, button: undefined }));

test("a connection lost during the check does not promise that nothing was charged", async () => {
  await fails((request) => request.socket.destroy(), { message: CONNECTION_LOST, button: TRY_AGAIN });
  await fails((_, r) => { r.write('{"half":'); setTimeout(() => r.destroy(), 20); }, { message: CONNECTION_LOST });
});

test("signed out while waiting: the report is not sent", () =>
  run({ sleeps: 5 }, async ({ check, posts }) => {
    await assert.rejects(check(async () => null), { message: SIGNED_OUT, button: undefined });
    assert.equal(posts().length, 0);
  }));

test("after a failed start, trying again works", () =>
  run({ sleeps: 130, holds: false }, async ({ check, posts }) => {
    await assert.rejects(check(), { message: NOT_STARTED });
    assert.deepEqual((await check()).data, { ok: true });
    assert.equal(posts().length, 1);
  }));

test("another check is running: the button does not offer a free try", () =>
  fails((_, r) => { r.statusCode = 409; r.end('{"detail":"You already have a check running."}'); }, { button: undefined }));
