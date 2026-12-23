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

test("the colours of findings are used for findings only", () => {
  // Red, amber and the green tint mean "high", "check" and "all clear" about the visitor's computer.
  // Notes, limits, help and errors must not borrow them.
  const lines = css.split("\n").filter((line) => /var\(--(?:ok|medium|high)-bg\)/.test(line));
  assert.ok(lines.length >= 6, "the finding colours are in use");
  for (const line of lines) assert.match(line, /^\.(?:ui-pill--|pc-result__verdict--)/, line.trim().slice(0, 80));
});

test("a phone is not asked which system it runs", () => {
  const launcher = read("../components/landing/ScanLauncher.tsx");
  assert.match(launcher, /phone \? null : detectedOS/);
  assert.match(launcher, /Pick your computer's system/);
});

test("on a phone the top bar keeps only what fits", () => {
  // Measured in a browser from 320 to 430 px: the name, "Guides", "Pricing" and "Sign in" need 383 px.
  // Signed in, the name, "Guides", "Your checks" and the 44 px account button need 455 px with the page's
  // margins (the rule stood at 430 px before, and 431 to 455 px was up to 24 px too wide).
  assert.match(css, /@media \(max-width: 460px\) \{[^}]*(?:\{[^}]*\}[^}]*)*\.pc-top__in:has\(\.pc-top__account a\) nav \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 389px\) \{[^}]*\.pc-top__in:has\(\.pc-signin\) nav \.is-mid \{ display: none; \}/);
});

test("the example report wraps a line that does not fit, so nothing is cut off on a small phone", () => {
  // The grey example hides what sticks out of its rounded box; at 320 to 360 px the program names were cut.
  assert.match(css, /\.pc-panel__part li \{[^}]*flex-wrap: wrap/);
});

test("\"We can't say all clear\" shows what to do first and what is missing in a block of its own", () => {
  // The view splits verdictText's words at one sentence. If that sentence is ever reworded, this test says so,
  // and the view falls back to showing the text as it comes.
  const view = read("../components/scan/ScanResultView.tsx");
  const marker = view.match(/const MISSING_STARTS = "([^"]+)"/)?.[1];
  assert.ok(marker, "the view names the sentence it splits at");
  assert.ok(read("../lib/scan/verdict.ts").includes(marker), "verdict.ts still has that sentence");
  assert.match(view, /pc-result__step[\s\S]*pc-result__next|scanner[\s\S]*pc-result__missing/);
  assert.match(css, /\.pc-result__missing \{/);
});


test("a full IPv6 address in a finding or in the AI answer breaks instead of widening the page", async () => {
  // Measured in a browser from 320 to 1440 px: before these rules the page was 435 px (finding) and 490 px
  // (AI answer) wide on a 390 px phone. The address is one word of 39 letters, so it must be allowed to
  // break, and the grid column it sits in must be allowed to be narrower than its longest word.
  const { analyze } = await import("../lib/scan/analyze.ts");
  const address = "2001:0db8:85a3:0000:0000:8a2e:0370:7334";
  const result = analyze(`  Proto  Local Address  Foreign Address  State  PID
  TCP    [::]:4444      [::]:0           LISTENING    6120
  TCP    [fe80::1c2d:3e4f:5a6b:7c8d%12]:51515   [${address}]:4444   ESTABLISHED   6120\n`);
  const shown = result.findings.filter((f) => f.severity === "high").flatMap((f) => [f.title, ...(f.evidence ?? [])]);
  assert.ok(shown.some((text) => text.includes(address)), "a red finding shows the whole address");

  const rule = (selector) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";
  for (const column of [".pc-result__list", ".pc-finding__body", ".pc-opinion"])
    assert.match(rule(column), /grid-template-columns: minmax\(0, 1fr\)/, `${column} may be narrower than its longest word`);
  for (const text of [".pc-finding__title", ".pc-finding__body", ".pc-opinion"])
    assert.match(rule(text), /overflow-wrap: anywhere/, `${text} breaks a long word`);
});

test("tabs answer to the arrow keys, and a code box that scrolls can be reached with the keyboard", () => {
  for (const file of ["../components/landing/ScanLauncher.tsx", "./app/page.tsx"]) {
    const text = read(file);
    assert.match(text, /role="tablist"[^>]*onKeyDown=\{tabKeys\}/, file);
    assert.equal((text.match(/role="tab"/g) ?? []).length, (text.match(/tabIndex=\{[^}]*\? 0 : -1\}/g) ?? []).length, `${file}: only the chosen tab is a Tab stop`);
  }
  const keys = read("../components/tabKeys.ts");
  assert.match(keys, /ArrowRight[\s\S]*ArrowLeft[\s\S]*Home[\s\S]*End/);
  // Up and Down belong to the page: with a tab in focus they still scroll it.
  assert.doesNotMatch(keys.replace(/\/\*[\s\S]*?\*\//g, ""), /ArrowUp|ArrowDown/);
  assert.match(read("../lib/guides.tsx"), /const Cmd = [^\n]*<ScrollBox name=\{name\}>/);
  assert.match(read("../components/ScrollBox.tsx"), /tabIndex=\{scrolls \? 0 : undefined\}/);
});

test("on the smallest phones the top bar keeps the page's side margin", () => {
  // Measured at 300 to 1024 px, signed in and out, with the account button at its real 44 px: the bar's
  // last piece ends where the page content ends. At 320 px signed in it was 25 px over (page 325 px wide).
  const small = css.match(/@media \(max-width: 350px\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(small, /\.pc-top__in:has\(\.pc-top__account a\) \.pc-mark__name \{[^}]*clip-path/);
  assert.match(small, /\.pc-top__account \.pc-signin \{ padding: 0 8px; \}/);
  // Signed in, "Pricing" leaves the bar up to 540 px: with it the bar needs 531 px.
  assert.match(css, /@media \(max-width: 540px\) \{[^}]*\.pc-top__in:has\(\.pc-top__account a\) nav \.is-mid \{ display: none; \}/);
  const chrome = read("../components/landing/Chrome.tsx");
  assert.match(chrome, /aria-label="PacketCheck home"/);
  assert.match(chrome, /<span className="pc-mark__name">PacketCheck<\/span>/);
});

test("two code boxes on one page get different spoken names", () => {
  const guides = read("../lib/guides.tsx");
  const netstat = guides.slice(guides.indexOf('slug: "read-netstat"'));
  const names = [...netstat.slice(0, netstat.indexOf("slug:", 10)).matchAll(/<Cmd name="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(names.length, 2);
  assert.equal(new Set(names).size, 2);
  assert.match(read("../components/ScrollBox.tsx"), /name \?\? \(firstLine \? `Code: \$\{firstLine\}` : "Code"\)/);
});
