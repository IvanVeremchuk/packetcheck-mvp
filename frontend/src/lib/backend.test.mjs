// A real local server plays the backend. Times are 20 times shorter than on the site:
// "after 3 seconds" is 150 ms here, "give up after 120 seconds" is 6,000 ms.
import assert from "node:assert/strict";
import http from "node:http";
import { before, test } from "node:test";
import { CHECK_FAILED, CONNECTION_LOST, createBackend, NOT_STARTED, SIGNED_OUT } from "./backend.ts";

const SECOND = 50;
const TIMES = { starting: 3 * SECOND, late: 60 * SECOND, giveUp: 120 * SECOND, pause: 3 * SECOND, awake: 600 * SECOND };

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
  const check = (getToken = async () => `token-${++tokens}`) =>
    backend.check("/scan", { report_text: "private report" }, getToken, (waiting) => waits.push(waiting));
  try {
    await play({ backend, check, waits, seen, posts: () => seen.filter((r) => r.method === "POST") });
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
      await assert.rejects(check(async () => `t${++tokens}`), { message: NOT_STARTED, retry: true });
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
    { message: "AI check failed, you were not charged: x", retry: true }));

test("an error page of the host is not shown to the visitor", () =>
  fails((_, r) => { r.statusCode = 502; r.end("<html>Bad gateway</html>"); }, { message: CHECK_FAILED, retry: true }));

test("no checks left: no button to try again", () =>
  fails((_, r) => { r.statusCode = 403; r.end('{"detail":"You\'ve used this month\'s 3 AI checks."}'); }, { retry: false }));

test("an ended sign-in is said in plain words", () =>
  fails((_, r) => { r.statusCode = 401; r.end('{"detail":"Invalid or expired token"}'); }, { message: SIGNED_OUT, retry: false }));

test("a connection lost during the check does not promise that nothing was charged", async () => {
  await fails((request) => request.socket.destroy(), { message: CONNECTION_LOST, retry: true });
  await fails((_, r) => { r.write('{"half":'); setTimeout(() => r.destroy(), 20); }, { message: CONNECTION_LOST });
});

test("signed out while waiting: the report is not sent", () =>
  run({ sleeps: 5 }, async ({ check, posts }) => {
    await assert.rejects(check(async () => null), { message: SIGNED_OUT, retry: false });
    assert.equal(posts().length, 0);
  }));

test("after a failed start, trying again works", () =>
  run({ sleeps: 130, holds: false }, async ({ check, posts }) => {
    await assert.rejects(check(), { message: NOT_STARTED });
    assert.deepEqual((await check()).data, { ok: true });
    assert.equal(posts().length, 1);
  }));
