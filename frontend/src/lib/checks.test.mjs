import assert from "node:assert/strict";
import { test } from "node:test";
import { cutSummary, lookupSummary } from "./checks.ts";

const say = (counts, cut = false) => lookupSummary({ found: 0, checked: 0, failed: 0, ipv6: 0, ...counts }, cut);

test("everything looked up", () => {
  assert.deepEqual(say({ found: 5, checked: 5 }), {
    complete: true,
    text: "All 5 public IPv4 addresses in this report were checked on AbuseIPDB. IPv6 addresses are not checked.",
  });
  assert.match(say({ found: 1, checked: 1 }).text, /^The only public IPv4 address in this report was checked/);
});

test("over the limit", () => {
  assert.deepEqual(say({ found: 40, checked: 12 }), {
    complete: false,
    text: "Only 12 of the 40 public IPv4 addresses in this report were checked on AbuseIPDB. 28 were left out: one check covers at most 12. IPv6 addresses are not checked. Not checked does not mean safe.",
  });
});

test("IPv6 only", () => {
  assert.deepEqual(say({ ipv6: 3 }), {
    complete: false,
    text: "No public IPv4 addresses in this report, so none were checked on AbuseIPDB. It also has 3 public IPv6 addresses, which were not checked: PacketCheck looks up only IPv4. Not checked does not mean safe.",
  });
});

test("every lookup failed", () => {
  assert.equal(
    say({ found: 5, failed: 5 }).text,
    "None of the 5 public IPv4 addresses in this report were checked on AbuseIPDB. 5 lookups failed. IPv6 addresses are not checked. Not checked does not mean safe.",
  );
});

test("some failed and some left out", () => {
  const { text } = say({ found: 14, checked: 11, failed: 1, ipv6: 1 });
  assert.match(text, /^Only 11 of the 14 /);
  assert.match(text, /2 were left out/);
  assert.match(text, /1 lookup failed\./);
  assert.match(text, /1 public IPv6 address, which was not checked/);
});

test("nothing to check is not called safe or unsafe", () => {
  assert.equal(say({}).text, "No public IPv4 addresses in this report, so none were checked on AbuseIPDB. IPv6 addresses are not checked.");
});

test("a cut report limits the claim to the part that was read", () => {
  assert.match(say({ found: 5, checked: 5 }, true).text, /^All 5 public IPv4 addresses in the part the AI read were/);
  assert.equal(
    cutSummary({ readLines: 312, totalLines: 480 }),
    "This report is too long for the AI: it read only the first 312 of 480 lines (not counting blank lines and ordinary connections inside your own computer). The rest was not read, and addresses that appear only there were not checked. The free rule check did read the whole report.",
  );
});

test("one address, and a line too long to send whole", () => {
  assert.match(say({ found: 1, failed: 1 }).text, /^The only public IPv4 address in this report was not checked on AbuseIPDB\. 1 lookup failed\./);
  assert.match(say({ found: 13, checked: 12 }).text, /1 was left out/);
  assert.match(cutSummary({ readLines: 0, totalLines: 1 }), /it read only its beginning\. /);
});
