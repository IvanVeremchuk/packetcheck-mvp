import assert from "node:assert/strict";
import { mkdtempSync, openAsBlob, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("lines inside the computer are sent when they have a login port: a tunnel looks like that", () => {
  const conn = (port) => `CONN\tTCP\t127.0.0.1\t52000\t127.0.0.1\t${port}\tEstablished\t70\tngrok.exe`;
  const listen = (port) => `LISTEN\tTCP\t127.0.0.1\t${port}\t70\tssh.exe`;
  const kept = [conn(3389), listen(5901), "RDP\tport\t33890", conn(33890), "  TCP    127.0.0.1:3389    127.0.0.1:52000    ESTABLISHED    71", "tcp4 0 0 127.0.0.1.52000 127.0.0.1.5900 ESTABLISHED"];
  const dropped = [conn(49672), listen(49671), "tcp4 0 0 127.0.0.1.52000 127.0.0.1.49671 ESTABLISHED"];
  assert.equal(condenseForAI([...kept, ...dropped].join("\n")).text, kept.join("\n"));
});

test("no connection inside the computer is sent, whatever the report looks like: /legal promises that", () => {
  const ours = (a, b, port = 49672) => ["CONN", "TCP", a, "52000", b, port, "Established", "70", "abc.exe"].join("\t");
  const shapes = {
    "own address on both sides": (port) => ours("192.168.1.20", "192.168.1.20", port),
    "own address, netstat": (port) => `  TCP    192.168.1.20:52000    192.168.1.20:${port}    ESTABLISHED    70`,
    "127.0.0.2": (port) => ours("127.0.0.1", "127.0.0.2", port),
    "127.0.0.2, netstat": (port) => `  TCP    127.0.0.1:52000    127.0.0.2:${port}    ESTABLISHED    70`,
    "spaces for tabs": (port) => ours("127.0.0.1", "127.0.0.1", port).replace(/\t/g, " "),
    quoted: (port) => `> ${ours("127.0.0.1", "127.0.0.1", port)}`,
    lsof: (port) => `node 70 anna 3u IPv4 0x1 0t0 TCP 127.0.0.1:52000->127.0.0.1:${port} (ESTABLISHED)`,
    "lsof, IPv6": (port) => `node 70 anna 3u IPv6 0x1 0t0 TCP [::1]:52000->[::1]:${port} (CLOSE_WAIT)`,
    "lsof, names": (port) => `node 70 anna 3u IPv4 0x1 0t0 TCP localhost:52000->localhost:${port} (ESTABLISHED)`,
    ss: (port) => `ESTAB 0 0 [::1]%lo:52000 [::1]%lo:${port} users:(("node",pid=70,fd=3))`,
    "ss with tcp": (port) => `tcp TIME-WAIT 0 0 127.0.0.1:52000 127.0.0.1:${port}`,
    "Linux netstat": (port) => `tcp6 0 0 ::1:52000 ::1:${port} ESTABLISHED 70/node`,
    "IPv4 in IPv6": (port) => `tcp6 0 0 ::ffff:127.0.0.1:52000 ::ffff:127.0.0.1:${port} ESTABLISHED 70/node`,
    "Mac netstat": (port) => `tcp6 0 0 ::1.52000 ::1.${port} ESTABLISHED`,
    "Mac netstat, UDP": (port) => `udp4 0 0 127.0.0.1.52000 127.0.0.1.${port}`,
    "short computer names, lsof": (port) => `node 70 anna 3u IPv4 0x1 0t0 TCP my-mac:52000->my-mac:${port} (ESTABLISHED)`,
    "short computer names, netstat": (port) => `tcp4 0 0 my-mac.52000 my-mac.${port} ESTABLISHED`,
    "in a table": (port) => `| TCP | 127.0.0.1:52000 | 127.0.0.1:${port} | ESTABLISHED |`,
    "in a list": (port) => `12. TCP 127.0.0.1:52000 127.0.0.1:${port} ESTABLISHED`,
    "in a list with dots": (port) => `• TCP 127.0.0.1:52000 127.0.0.1:${port} ESTABLISHED`,
    "with line numbers": (port) => `12: TCP 127.0.0.1:52000 127.0.0.1:${port} ESTABLISHED`,
    "in a long list": (port) => `12345. TCP 127.0.0.1:52000 127.0.0.1:${port} ESTABLISHED`,
    "marked as code": (port) => `\`TCP 127.0.0.1:52000 127.0.0.1:${port} ESTABLISHED\``,
    "PowerShell table": (port) => `127.0.0.1 52000 127.0.0.1 ${port} Established`,
  };
  for (const [name, shape] of Object.entries(shapes)) {
    assert.equal(condenseForAI(`${line(1)}\n${shape(49672)}\n${line(2)}`).text, `${line(1)}\n${line(2)}`, name);
    assert.equal(condenseForAI(shape(3389)).text, shape(3389), `${name}, login port`);
  }
  assert.equal(condenseForAI(`${line(1)}\n [chrome.exe]\n  TCP    127.0.0.1:52000    127.0.0.1:49672    ESTABLISHED\n [node.exe]`).text, `${line(1)}\n [chrome.exe]`);
});

test("open ports, other computers and other lines stay in", () => {
  const kept = ["  TCP    0.0.0.0:135    0.0.0.0:0    LISTENING    1048", "  TCP    [::]:135    [::]:0    LISTENING    1048", "tcp4 0 0 *.7000 *.* LISTEN", "LISTEN 0 1 127.0.0.1:631 0.0.0.0:*", "udp4 0 0 *.5353 *.*",
    "CONN\tTCP\t192.168.1.20\t50000\t192.168.1.7\t445\tEstablished\t4\tSystem", "tcp6 0 0 2001:db8:1:2.50000 2001:db8:1:2.443 ESTABLISHED", "TASK\tuser-crontab\t0 5 0 5 /bin/x", "SESSION\tanna console Dec 22 10:00",
    "a->a 4100 root 4u IPv4 0x2 0t0 TCP 192.168.0.20:9999->203.0.113.25:61022 (ESTABLISHED)", "AUTORUN\tHKCU\tUpd\tpowershell -w hidden 1->1"];
  assert.equal(condenseForAI(kept.join("\n")).text, kept.join("\n"));
});

test("a file that PowerShell wrote with > (UTF-16), opened with the file button", async () => {
  const inside = "  TCP    127.0.0.1:52000    127.0.0.1:49672    ESTABLISHED    70";
  const folder = mkdtempSync(join(tmpdir(), "packetcheck-test-"));
  try {
    const path = join(folder, "report.txt");
    writeFileSync(path, Buffer.from(`\uFEFF${line(1)}\r\n${inside}\r\n${line(2)}\r\n`, "utf16le"));
    const text = await (await openAsBlob(path)).text(); // the page reads the file with file.text() too
    assert.ok(text.includes("\0"), "the zeros are there");
    assert.deepEqual(condenseForAI(text), { text: `${line(1)}\n${line(2)}`, readLines: 2, totalLines: 2, cut: false });
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("one endless line is cut, and counts as not fully read", () => {
  assert.deepEqual(condenseForAI("y".repeat(50), 10), { text: "y".repeat(10), readLines: 0, totalLines: 1, cut: true });
});
