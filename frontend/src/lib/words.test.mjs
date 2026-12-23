// Sentences that promise something. Each one is held against the code that makes it true.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CHARGE_RULE, CHARGE_RULE_API, CHARGE_RULE_HERE, NO_ADDRESSES } from "./checks.ts";

const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const pages = (dir = new URL("../", import.meta.url)) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const at = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
    if (entry.isDirectory()) return entry.name === "api" ? [] : pages(at);
    return /\.tsx?$/.test(entry.name) ? [[at.pathname, readFileSync(at, "utf8")]] : [];
  });

test("what a check costs is said with one word, and never with 'charged'", () => {
  for (const text of [CHARGE_RULE, CHARGE_RULE_HERE, CHARGE_RULE_API, NO_ADDRESSES]) assert.doesNotMatch(text, /charge/i);
  assert.equal(
    CHARGE_RULE_HERE,
    "This takes 1 check from your count once the answer is ready; a failed check takes none. If you close the page or lose the connection before the answer arrives, it still takes one; pressing Try again in the same tab within about 10 minutes brings that answer without using another.",
  );
  assert.equal(CHARGE_RULE.replace(/^An AI check/, "This"), CHARGE_RULE_HERE);
  assert.ok(CHARGE_RULE_HERE.startsWith(CHARGE_RULE_API.replace(/^An AI check/, "This").slice(0, -1)));
  // "Charged" stays where it is about money: a checkout that did not open, payments that are closed.
  // Everywhere else a visitor reads about checks. lib/backend.ts and lib/payments.ts are not ours to change.
  for (const [file, text] of pages()) {
    if (/lib\/(backend|payments|guides)\.tsx?$|SubscribeButton\.tsx$/.test(file)) continue;
    const said = text.split("\n").filter((line) => !/^\s*(\/\/|\/?\*)/.test(line) && /["'`>][^"'`<]*\b(not |was |is |are )?charged\b/i.test(line));
    assert.deepEqual(said, [], file);
  }
});

test("'about 10 minutes' and 'in the same tab' are what the code does", () => {
  // The backend keeps a charged answer this long, in memory.
  assert.match(readFileSync(new URL("../../../backend/repeats.py", import.meta.url), "utf8"), /^KEEP_SECONDS = 10 \* 60$/m);
  // The page keeps the check's number in the tab's own storage: a new tab does not know it.
  const backend = read("./backend.ts");
  assert.match(backend, /sessionStorage\.setItem\(OPEN_KEY/);
  assert.doesNotMatch(backend, /localStorage/);
  assert.match(backend, /export const TRY_AGAIN = "Try again";/);
});

test("the scanner is never said to write nothing: it saves its report", () => {
  for (const [file, text] of pages()) assert.doesNotMatch(text, /writes? nothing/i, file);
  assert.match(read("../app/page.tsx"), /It changes nothing and sends nothing\./);
  assert.match(readFileSync(new URL("../../public/scan/packetcheck-scan.ps1", import.meta.url), "utf8"), /Set-Content -Path \$file/);
});

test("/legal says that neither the report nor the log is saved, and the backend has nothing to save them with", () => {
  const legal = read("../app/legal/page.tsx");
  assert.match(legal, /We do not save the report or the log\./);
  assert.match(legal, /Last updated 23 December 2026/);
  for (const file of ["main.py", "utils.py", "repeats.py"]) {
    const code = readFileSync(new URL(`../../../backend/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(code, /\bopen\(|\.write\(|sqlite|psycopg|redis|pymongo|boto3|logging\.|logger\./, file);
  }
});

test("the bank step says which number not to call", () => {
  assert.match(read("../app/page.tsx"), /Use the number on the back of your card, not a number the caller gave you\./);
});

test("the Windows command is explained with what the scanner really does", () => {
  const docs = read("../app/docs/page.tsx");
  assert.match(docs, /Many Windows PCs block scripts by default/);
  assert.match(docs, /A work PC&apos;s own policy can still block it\./);
  const scanner = readFileSync(new URL("../../public/scan/packetcheck-scan.ps1", import.meta.url), "utf8");
  const code = scanner.split("\n").filter((line) => !line.trim().startsWith("#") && !/^\s*Write-Host/.test(line)).join("\n");
  // It changes no setting and reaches no server; the only things it writes are the report and the clipboard.
  assert.doesNotMatch(code, /Set-ExecutionPolicy|Invoke-WebRequest|Invoke-RestMethod|WebClient|Start-BitsTransfer|\bcurl\b|\biwr\b|\birm\b|Set-ItemProperty|New-ItemProperty|Remove-Item|Stop-Process|Stop-Service|Set-Service|New-Item\b|reg(\.exe)? add|schtasks|RunAs/i);
  assert.deepEqual(code.match(/\b(Set-Content|Out-File|Add-Content|Set-Clipboard|Start-Process)\b/g), ["Set-Content", "Set-Clipboard", "Start-Process"]);
});
