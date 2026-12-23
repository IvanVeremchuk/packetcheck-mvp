// Runs the macOS and Linux scanner with made-up system commands, so it reads nothing about the real connections.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { analyze } from "./analyze.ts";
import { verdictText } from "./verdict.ts";

const SCRIPT = fileURLToPath(new URL("../../../public/scan/packetcheck-scan.sh", import.meta.url));
const QUIET = ["who", "ps", "launchctl", "dscl", "getent", "crontab", "systemctl", "plutil", "sw_vers"];

// All made-up commands are one file with many names: macOS checks every new program file, which is slow.
const bin = mkdtempSync(join(tmpdir(), "packetcheck-test-"));
writeFileSync(join(bin, "command"), '#!/bin/sh\n. "$FAKE/${0##*/}"\n', { mode: 0o755 });
for (const name of ["uname", "id", "lsof", "ss", "netstat", ...QUIET]) symlinkSync("command", join(bin, name));
after(() => rmSync(bin, { recursive: true }));

/** The report, when the commands print these texts. A command that is not given fails (exit 127). */
function report(system, commands) {
  const dir = mkdtempSync(join(tmpdir(), "packetcheck-test-"));
  try {
    const all = { uname: `echo ${system}`, id: "echo 501", ...Object.fromEntries(QUIET.map((name) => [name, ""])), lsof: "exit 127", ss: "exit 127", netstat: "exit 127", ...commands };
    for (const [name, body] of Object.entries(all)) writeFileSync(join(dir, name), `${body}\n`);
    const out = join(dir, "report.txt");
    const run = spawnSync("sh", [SCRIPT], { env: { PATH: `${bin}:/usr/bin:/bin`, FAKE: dir, HOME: dir, PACKETCHECK_OUT: out, PACKETCHECK_NOCLIP: "1", PACKETCHECK_NOOPEN: "1" }, encoding: "utf8" });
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
  assert.match(script, /\$pref = if \(\$isAdmin\) \{ Get-MpPreference \}[^]*-notmatch 'N\/A'/, "exclusions only as administrator");
  assert.match(script, /'INFO', 'admins', 'unknown'/);
  assert.match(script, /CloseWait\|FinWait\|LastAck/, "connections that are closing are not live");
});

test("the Windows scanner never says that a report was saved or copied when it was not", () => {
  const script = readFileSync(new URL("../../../public/scan/packetcheck-scan.ps1", import.meta.url), "utf8");
  // Errors are silent in this script, so each of these commands must stop at an error and be caught.
  assert.match(script, /try \{ \$out \| Set-Content -Path \$file [^\n]*-ErrorAction Stop; \$saved = \$true; break \} catch/, "the next name after an error");
  assert.match(script, /Set-Clipboard -ErrorAction Stop; \$copied = \$true \} catch/);
  assert.match(script, /if \(\$saved\) \{ try \{ Start-Process -FilePath \$file \}/, "opens only what it saved");
  assert.match(script, /if \(\$saved\) \{ Write-Host "  Report saved to: \$file"/);
  assert.equal(script.match(/packetcheck-report/g).length, 1, "one place for the name");
});

test("a list from the system that failed or was cut never looks complete", () => {
  const heading = "State Recv-Q Send-Q Local Address:Port Peer Address:Port";
  const three = [heading, "tcp 0 0 0.0.0.0:631 0.0.0.0:* LISTEN", "tcp 0 0 192.168.1.20:50000 142.250.80.46:443 ESTABLISHED"];
  const lists = { nothing: "exit 127", "only the heading": print(heading), "the heading, then an error": `${print(heading)}\nexit 1`, "three lines, then an error": `${print(...three)}\nexit 1` };
  for (const [name, body] of Object.entries(lists)) {
    for (const [system, command] of [["Linux", "ss"], ["Linux", "netstat"], ["Darwin", "netstat"]]) {
      const result = analyze(report(system, { lsof: LSOF, [command]: body }));
      assert.deepEqual([result.verdict, result.gaps.includes("part-list")], ["review", true], `${system}, ${command}: ${name}`);
      assert.doesNotMatch(verdictText(result).text, /sudo|password/);
      assert.match(verdictText(result).text, /Ask someone you know and trust, not someone who called you, to check it\.\nWe found .*did not give its whole list of connections/);
    }
  }
});

test("what the system's list gave before an error is kept, so a visible stranger is red", () => {
  const lines = print("LISTEN 0 128 0.0.0.0:22 0.0.0.0:*", "ESTAB 0 0 192.168.1.20:22 203.0.113.25:51822");
  for (const netstat of ["exit 127", "exit 0", print("tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN") + "\nexit 1"]) {
    const text = report("Linux", { ss: `${lines}\nexit 1`, netstat });
    assert.deepEqual(sockets(text).length, 2, "nothing double");
    assert.equal(analyze(text).verdict, "alert", netstat);
    assert.ok(analyze(text).gaps.includes("part-list"), netstat);
  }
  assert.ok(!analyze(report("Linux", { ss: `${lines}\nexit 1`, netstat: print("tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN") })).gaps.includes("part-list"), "netstat gave the whole list");
});

test("a door on [::1]%lo is only for this computer", () => {
  const text = report("Linux", { ss: print("LISTEN 0 1 [::1]%lo:5900 [::]:*", "ESTAB 0 0 192.168.1.20:50000 142.250.80.46:443") });
  assert.ok(sockets(text).includes("LISTEN TCP ::1%lo 5900  ?"), text);
  assert.deepEqual(analyze(text).findings.map((finding) => finding.id), []);
  // The report of the scanner before this fix, and ss pasted by hand.
  assert.deepEqual(analyze(text.replace("::1%lo", "::1]%lo")).findings, []);
  assert.deepEqual(analyze("LISTEN 0 1 [::1]%lo:5900 [::]:*\nESTAB 0 0 192.168.1.20:50000 142.250.80.46:443").findings, []);
});

test("a door only for this computer does not hide the same port open to others", () => {
  const own = print("COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME", "ssh 700 anna 20u IPv4 0x3 0t0 TCP 127.0.0.1:5900 (LISTEN)", "node 701 anna 20u IPv6 0x3 0t0 TCP [::1]:9999 (LISTEN)");
  const text = {
    Darwin: report("Darwin", { lsof: own, netstat: print("tcp4 0 0 127.0.0.1.5900 *.* LISTEN", "tcp6 0 0 *.5900 *.* LISTEN", "tcp6 0 0 ::1.9999 *.* LISTEN", "tcp4 0 0 192.168.1.20.9999 *.* LISTEN") }),
    Linux: report("Linux", { lsof: own, ss: print("LISTEN 0 1 127.0.0.1:5900 0.0.0.0:*", "LISTEN 0 1 [::]:5900 [::]:*", "LISTEN 0 1 [::1]:9999 [::]:*", "LISTEN 0 1 192.168.1.20:9999 0.0.0.0:*") }),
  };
  for (const [system, lines] of Object.entries(text)) {
    const doors = sockets(lines);
    assert.equal(doors.length, 4, `${system}: ${doors}`);
    assert.ok(doors.some((door) => /TCP (\*|::) 5900/.test(door)) && doors.includes("LISTEN TCP 192.168.1.20 9999  ?"), system);
    assert.ok(analyze(lines).findings.some((finding) => finding.id === "listen-VNC screen sharing"), system);
  }
});

test("two visitors with the same port numbers are two connections, and one written in two ways is one", () => {
  const lsof = print("COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME", "node 700 anna 20u IPv4 0x3 0t0 TCP 192.168.1.20:9999->192.168.1.7:51822 (ESTABLISHED)", "node 700 anna 21u IPv6 0x3 0t0 TCP [fe80:e::1]:9999->[fe80:e::2]:51823 (ESTABLISHED)",
    "node 700 anna 22u IPv6 0x3 0t0 TCP [2001:db8::1]:9999->[2001:db8::2]:51824 (ESTABLISHED)");
  const text = report("Darwin", { lsof, netstat: print("tcp4 0 0 192.168.1.20.9999 192.168.1.7.51822 ESTABLISHED", "tcp4 0 0 192.168.1.20.9999 203.0.113.25.51822 ESTABLISHED", "tcp6 0 0 fe80::1%en0.9999 fe80::2%en0.51823 ESTABLISHED", "tcp6 0 0 2001:db8::1.9999 2001:db8::2.51824 ESTABLISHED") });
  assert.equal(sockets(text).length, 4);
  assert.ok(sockets(text).includes("CONN TCP 192.168.1.20 9999 203.0.113.25 51822 ESTABLISHED  ?"));
});

test("as administrator without lsof: complete, but it says that names are missing", () => {
  const result = analyze(report("Linux", { id: "echo 0", ss: COMPUTERS["Linux, ss"][1].ss.replace(/.*203\.0\.113.*\n/, "") }));
  assert.deepEqual(result.gaps, ["some-names"]);
});

test("programs: a path with a space, a name that starts with a dash, and only the names we look for", () => {
  const ps = print("  1 /sbin/init", " 700 /opt/My Apps/node", " 800 -anydesk", " 801 /tmp/x y", " 802 /usr/bin/vim", " 803 /opt/AutodeskDesktopApp", " 804 /opt/ToDesk");
  const text = report("Darwin", { ps, lsof: LSOF });
  assert.deepEqual(text.split("\n").filter((line) => line.startsWith("PROC")), ["PROC\t-anydesk\t800\t-anydesk", "PROC\tx y\t801\t/tmp/x y", "PROC\tToDesk\t804\t/opt/ToDesk"]);
  assert.match(text, /\tnode\t\/opt\/My Apps\/node\n/);
});

test("500 connections of other users do not slow the scanner down", () => {
  const many = Array.from({ length: 500 }, (_, n) => `ESTAB 0 0 192.168.1.20:443 198.51.100.${n % 250}:${40000 + n}`);
  const start = performance.now();
  const text = report("Linux", { ss: print("LISTEN 0 1 0.0.0.0:443 0.0.0.0:*", ...many) });
  assert.ok(performance.now() - start < 6000);
  assert.equal(sockets(text).length, 501);
});
