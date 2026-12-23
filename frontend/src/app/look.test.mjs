// Rules of the look that are easy to break without seeing it on the screen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const css = read("./landing.css");
const layout = read("./layout.tsx");
const home = read("./page.tsx");

test("fonts and styles come from this site only, never from another company's server", () => {
  for (const [name, text] of [["layout.tsx", layout], ["landing.css", css], ["globals.css", read("./globals.css")]]) {
    assert.doesNotMatch(text, /fontshare|fonts\.googleapis|fonts\.gstatic|@import\s+url\(\s*["']?https?:/i, name);
    assert.doesNotMatch(text, /<link[^>]+rel=["']stylesheet["'][^>]+https?:/i, name);
  }
});

test("no motion is longer than 300 ms", () => {
  const times = [...css.matchAll(/(\d*\.?\d+)(ms|s)\b/g)]
    .filter((m) => /(transition|animation|--dur|delay)[^;{}]*$/.test(css.slice(Math.max(0, m.index - 200), m.index)))
    .map((m) => Number(m[1]) * (m[2] === "s" ? 1000 : 1));
  assert.ok(times.length > 3, "motion times were found");
  assert.ok(Math.max(...times) <= 300, `longest is ${Math.max(...times)} ms`);
});

test("nothing loops, and motion stops for people who ask for less of it", () => {
  assert.doesNotMatch(css, /infinite/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("the first-aid steps and the phone note are on the home page", () => {
  assert.match(home, /pc-aid/);
  assert.match(home, /\/guides\/someone-accessed-my-computer/);
  assert.match(read("../components/landing/ScanLauncher.tsx"), /pc-launcher__phone/);
});

test("an example result says that it is not the visitor's computer", () => {
  assert.match(read("../components/scan/ScanResultView.tsx"), /data-example/);
  assert.match(home, /not your computer/i);
});
