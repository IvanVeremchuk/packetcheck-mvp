import assert from "node:assert/strict";
import { test } from "node:test";
import { condenseForAI } from "./analyze.ts";

const line = (n) => `  TCP    192.168.1.24:${50000 + n}     45.137.21.${n % 250}:4444       ESTABLISHED     3316`;
const lines = (count) => Array.from({ length: count }, (_, n) => line(n)).join("\n");

test("a short report is sent whole", () => {
  assert.deepEqual(condenseForAI(lines(3)), { text: lines(3), readLines: 3, totalLines: 3, cut: false });
});

test("a long report says how many lines are sent, and ends at a whole line", () => {
  const { text, readLines, totalLines, cut } = condenseForAI(lines(1000));
  assert.equal(cut, true);
  assert.equal(totalLines, 1000);
  assert.ok(text.length <= 24000);
  assert.equal(text, lines(readLines));
  // one more line would not have fitted
  assert.ok(lines(readLines + 1).length > 24000);
});

test("a report of exactly the limit is not called cut", () => {
  const text = "x".repeat(99);
  assert.equal(condenseForAI(`${text}\n${text}`, 199).cut, false);
  assert.equal(condenseForAI(`${text}\n${text}`, 198).cut, true);
});

test("lines inside the computer and blank lines are neither sent nor counted", () => {
  const local = "  TCP    127.0.0.1:49671        127.0.0.1:49672        ESTABLISHED     7720";
  assert.deepEqual(condenseForAI(`${line(1)}\r\n\r\n${local}\n${line(2)}\n`), {
    text: `${line(1)}\n${line(2)}`, readLines: 2, totalLines: 2, cut: false,
  });
});

test("one endless line is cut, and counts as not fully read", () => {
  assert.deepEqual(condenseForAI("y".repeat(50), 10), { text: "y".repeat(10), readLines: 0, totalLines: 1, cut: true });
});
