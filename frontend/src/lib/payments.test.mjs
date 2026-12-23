// The switch for payments: closed unless somebody opens them on purpose.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, test } from "node:test";

const NAME = "NEXT_PUBLIC_PAYMENTS_OPEN";
const before = process.env[NAME];
after(() => (before === undefined ? delete process.env[NAME] : (process.env[NAME] = before)));

let round = 0;
/** The module as a build with this value of the setting has it. */
const withSetting = (value) => {
  if (value === undefined) delete process.env[NAME];
  else process.env[NAME] = value;
  return import(`./payments.ts?${++round}`);
};

test("only the exact word true opens payments", async () => {
  for (const value of [undefined, "", "false", "0", "1", "TRUE", "yes", " true"]) {
    assert.equal((await withSetting(value)).PAYMENTS_OPEN, false, String(value));
  }
  assert.equal((await withSetting("true")).PAYMENTS_OPEN, true);
});

test("closed: no sentence has a price or offers to buy", async () => {
  const { PRICE_TEXT, NOT_FOR_SALE, PAYMENTS_CLOSED } = await withSetting(undefined);
  for (const text of [...Object.values(PRICE_TEXT), NOT_FOR_SALE, PAYMENTS_CLOSED]) {
    assert.doesNotMatch(text, /[$]|\bbuy\b|\bpay only\b|\bpro\b|\bpack\b/i);
  }
  assert.match(PRICE_TEXT.usedUp, /not for sale yet/);
});

test("open: the texts of before", async () => {
  const { PRICE_TEXT } = await withSetting("true");
  assert.equal(PRICE_TEXT.fact, "3 free AI checks a month, then $3 for 10 more");
  assert.equal(PRICE_TEXT.usedUp, "A 10-check pack is $3 and never expires.");
});

const files = readdirSync(new URL("..", import.meta.url), { recursive: true })
  .filter((name) => /[.]tsx?$/.test(name))
  .map((name) => ({ name, text: readFileSync(new URL(`../${name}`, import.meta.url), "utf8") }));

test("every file with a price, an offer or a buy button asks the switch", () => {
  const selling = files.filter(({ text }) => /[$]\d|<SubscribeButton|"Offer"|checkout[.]sessions[.]create/.test(text));
  assert.ok(selling.length >= 5, "found the files");
  for (const { name, text } of selling) assert.match(text, /\bPAYMENTS_OPEN\b/, name);
});

test("the checkout route looks at the switch before anything else", () => {
  const { text } = files.find(({ name }) => name.endsWith("checkout/route.ts"));
  assert.match(text, /POST\([^)]*\) \{\s*if \(!PAYMENTS_OPEN\) return new Response\(PAYMENTS_CLOSED, \{ status: 403 \}\);/);
});

test("the webhook and the billing page do not ask the switch: nobody loses what they paid for", () => {
  const routes = files.filter(({ name }) => /webhook|billing-portal|purchase[.]ts|credits[.]ts/.test(name));
  assert.equal(routes.length, 5);
  for (const { name, text } of routes) assert.doesNotMatch(text, /payments"|PAYMENTS_OPEN/, name);
});

test("no alert boxes: errors are sentences on the page", () => {
  for (const { name, text } of files) assert.doesNotMatch(text, /\b(alert|confirm|prompt)\(/, name);
});
