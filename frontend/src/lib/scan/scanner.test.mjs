// Runs the macOS and Linux scanner with made-up system commands, so it reads nothing about the real connections.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyze } from "./analyze.ts";

const SCRIPT = fileURLToPath(new URL("../../../public/scan/packetcheck-scan.sh", import.meta.url));
const QUIET = ["who", "ps", "launchctl", "dscl", "getent", "crontab", "systemctl", "plutil", "sw_vers"];

/** The report, when the commands print these texts. A command that is not given does not exist (exit 127). */
function report(system, commands) {
  const dir = mkdtempSync(join(tmpdir(), "packetcheck-test-"));
  try {
    const all = { uname: `echo ${system}`, id: "echo 501", ...Object.fromEntries(QUIET.map((name) => [name, ""])), lsof: "exit 127", ss: "exit 127", netstat: "exit 127", ...commands };
    for (const [name, body] of Object.entries(all)) writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    const out = join(dir, "report.txt");
    const run = spawnSync("sh", [SCRIPT], { env: { PATH: `${dir}:/usr/bin:/bin`, HOME: dir, PACKETCHECK_OUT: out, PACKETCHECK_NOCLIP: "1", PACKETCHECK_NOOPEN: "1" }, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    return readFileSync(out, "utf8");
  } finally {
    rmSync(dir, { recursive: true });
  }
}
const print = (...lines) => `cat <<'END'\n${lines.join("\n")}\nEND`;
const sockets = (text) => text.split("\n").filter((line) => /^(LISTEN|CONN)/.test(line)).map((line) => line.split("\t").slice(0, 9).join(" ").trim()).sort();

const LSOF = print("COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME", "node 700 anna 20u IPv6 0x3 0t0 TCP *:3000 (LISTEN)", "firefox 701 anna 21u IPv4 0x4 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)");
const STRANGER = "CONN TCP 192.168.1.20 22 203.0.113.25 51822 ESTABLISHED  ?";
const EXPECTED = ["CONN TCP 192.168.1.20 50000 142.250.80.46 443 ESTABLISHED 701 firefox", STRANGER, "LISTEN TCP * 3000 700 node", "LISTEN TCP * 22  ?"].sort();

const NETSTAT = (word) => ["Active Internet connections (servers and established)", "Proto Recv-Q Send-Q Local Address Foreign Address State", "tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN",
  "tcp6 0 0 :::3000 :::* LISTEN", `tcp 0 0 192.168.1.20:50000 142.250.80.46:443 ${word}`, `tcp 0 0 192.168.1.20:22 203.0.113.25:51822 ${word}`, "tcp 0 0 192.168.1.20:50001 142.250.80.46:443 TIME_WAIT"];
const COMPUTERS = {
  "Mac, netstat": ["Darwin", { netstat: print("Active Internet connections (including servers)", "Proto Recv-Q Send-Q  Local Address  Foreign Address  (state)", "tcp4 0 0 *.22 *.* LISTEN", "tcp6 0 0 *.22 *.* LISTEN", "tcp46 0 0 *.3000 *.* LISTEN",
    "tcp4 0 0 192.168.1.20.50000 142.250.80.46.443 ESTABLISHED", "tcp4 0 0 192.168.1.20.22 203.0.113.25.51822 ESTABLISHED", "tcp4 0 0 192.168.1.20.50001 142.250.80.46.443 TIME_WAIT") }],
  "Linux, ss": ["Linux", { ss: print("State Recv-Q Send-Q Local Address:Port Peer Address:Port Process", "LISTEN 0 128 0.0.0.0:22 0.0.0.0:*", "LISTEN 0 128 [::]:22 [::]:*", "LISTEN 0 511 *:3000 *:*",
    "ESTAB 0 0 192.168.1.20:50000 142.250.80.46:443", "ESTAB 0 0 192.168.1.20:22 203.0.113.25:51822", "TIME-WAIT 0 0 192.168.1.20:50001 142.250.80.46:443") }],
  "Linux without ss, in German": ["Linux", { netstat: `if [ "$LC_ALL" = C ]; then ${print(...NETSTAT("ESTABLISHED"))}\nelse ${print(...NETSTAT("VERBUNDEN"))}\nfi` }],
};

test("without administrator rights: every connection is there once, with a ? when its program has no name", () => {
  for (const [name, [system, commands]] of Object.entries(COMPUTERS)) {
    const text = report(system, { lsof: LSOF, ...commands });
    assert.deepEqual(sockets(text).map((line) => line.replace(/TCP (0\.0\.0\.0|::) /, "TCP * ")).sort(), EXPECTED, name);
    const result = analyze(text);
    assert.deepEqual([result.verdict, result.gaps], ["alert", ["some-names"]], name);
    // The same computer without the stranger.
    const normal = analyze(text.split("\n").filter((line) => !/203\.0\.113|TCP\t\S+\t22\t|^SHARING/.test(line)).join("\n"));
    assert.equal(normal.verdict, "clear", name);
  }
});

test("the Windows scanner does not look for words that Windows translates", () => {
  // There is no PowerShell here to run it, so this reads its text.
  const script = readFileSync(new URL("../../../public/scan/packetcheck-scan.ps1", import.meta.url), "utf8");
  assert.doesNotMatch(script, /'(LISTENING|ESTABLISHED|SYN_SENT|Active)'|command completed|localgroup administrators/);
});

test("when the system's list is missing, the report does not claim to be complete", () => {
  assert.ok(analyze(report("Linux", { lsof: LSOF })).gaps.includes("own-only"));
});
