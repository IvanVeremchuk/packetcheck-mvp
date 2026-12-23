// The free check must never say "all clear" about something it did not see. Addresses are made up or for examples.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { analyze, condenseForAI, SAMPLE_WINDOWS_NETSTAT } from "./analyze.ts";
import { counted, verdictText } from "./verdict.ts";

const OUTSIDE = "203.0.113.25";
const win = (local, remote, state, pid = 1320) => `  TCP    ${local}    ${remote}    ${state}    ${pid}`;
const WIN_OPEN = win("0.0.0.0:135", "0.0.0.0:0", "LISTENING", 1012);
const WIN_WEB = win("192.168.1.20:50412", "142.250.80.46:443", "ESTABLISHED", 8840);
const row = (...fields) => fields.join("\t");
const scan = (...rows) => [
  "#PACKETCHECK v1 os=windows date=2026-12-22T10:00:00", row("INFO", "os", "Windows"), row("INFO", "elevated", "0"),
  row("LISTEN", "TCP", "0.0.0.0", "135", "1012", "svchost.exe", ""),
  row("CONN", "TCP", "192.168.1.20", "50412", "142.250.80.46", "443", "Established", "8840", "chrome.exe", ""),
  ...rows, row("INFO", "seconds", "4.6"),
].join("\n");

const read = (...lines) => {
  const result = analyze(lines.join("\n"));
  return { ...result, ...verdictText(result), ids: result.findings.map((finding) => finding.id) };
};
const finding = (result, id) => result.findings.find((one) => one.id === id);
const notClear = (result, gap) => {
  assert.notEqual(result.verdict, "clear");
  assert.doesNotMatch(result.title, /No remote access/);
  if (gap) assert.ok(result.gaps.includes(gap), `gaps: ${result.gaps}`);
};

// ---- somebody is connected

test("the report from the live site: Remote Desktop in use, without a line for the open port", () => {
  const result = read("  Proto  Local Address  Foreign Address  State  PID", WIN_OPEN, WIN_WEB, win("192.168.1.20:3389", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.equal(result.verdict, "alert");
  assert.equal(result.title, "Signs of remote access");
  const { severity, title, detail } = finding(result, "inbound-3389");
  assert.equal(severity, "high");
  assert.equal(title, "A connection uses this computer's port for Remote Desktop (RDP)");
  assert.match(detail, /internet \(203\.0\.113\.25\) is connected to port 3389 .*signed in from there, or is trying to.*no line that shows this port as open, so we do not know/);
  assert.doesNotMatch(detail, /is logged in/);
});

test("with the line for the open port the words stay as they were", () => {
  const result = read(win("0.0.0.0:3389", "0.0.0.0:0", "LISTENING"), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.equal(finding(result, "inbound-3389").title, "Someone is connected to this computer over Remote Desktop (RDP)");
  assert.equal(finding(result, "inbound-3389").detail, "An address on the internet (203.0.113.25) is logged in to this computer right now.");
});

const IN = {
  "Windows netstat": (port) => win(`192.168.1.20:${port}`, `${OUTSIDE}:51822`, "ESTABLISHED"),
  "Windows netstat -n": (port) => `  TCP    192.168.1.20:${port}    ${OUTSIDE}:51822    ESTABLISHED`,
  "Windows netstat, IPv6": (port) => win(`[2001:db8::5]:${port}`, "[2001:db8:9::7]:51822", "ESTABLISHED"),
  "Linux netstat": (port) => `tcp        0      0 192.168.1.20:${port}    ${OUTSIDE}:51822    ESTABLISHED 900/x`,
  "Linux netstat, IPv4 in IPv6": (port) => `tcp6       0      0 ::ffff:192.168.1.20:${port}    ::ffff:${OUTSIDE}:51822    ESTABLISHED -`,
  "macOS netstat": (port) => `tcp4       0      0  192.168.1.20.${port}    ${OUTSIDE}.51822    ESTABLISHED`,
  "ss -tn": (port) => `ESTAB  0  0  192.168.1.20:${port}  ${OUTSIDE}:51822`,
  "ss -tunap": (port) => `tcp  ESTAB  0  0  [::ffff:192.168.1.20]:${port}  [::ffff:${OUTSIDE}]:51822  users:(("x",pid=9,fd=3))`,
  lsof: (port) => `x  900 root  3u  IPv4 0x1  0t0  TCP 192.168.1.20:${port}->${OUTSIDE}:51822 (ESTABLISHED)`,
  "our scanner": (port) => scan(row("CONN", "TCP", "192.168.1.20", port, OUTSIDE, "51822", "Established", "1320", "x", "")),
};
// The same line seen from the computer that connects out.
const swap = (line, port) => line.replace(new RegExp(`([.:\\t])${port}(?!\\d)`), "$1PORT").replace("51822", port).replace("PORT", "51822");

test("every format: login ports count without a line for the open port, and only on this side", () => {
  for (const [name, line] of Object.entries(IN)) {
    for (const port of [22, 23, 3389, 5900, 5901, 5905]) {
      const incoming = read(line(port));
      assert.equal(finding(incoming, `inbound-${port}`)?.severity, "high", `${name}, ${port}`);
      assert.equal(incoming.verdict, "alert", `${name}, ${port}`);
      const outgoing = read(swap(line(port), port));
      assert.equal(outgoing.connections, incoming.connections, `${name}, ${port}: the swapped line is read`);
      assert.deepEqual(outgoing.ids, [], `${name}: connecting out to port ${port}`);
    }
  }
});

test("when the direction is not clear, it says so and is not red", () => {
  for (const line of [win("192.168.1.20:3389", `${OUTSIDE}:443`, "ESTABLISHED"), win("192.168.1.20:3389", `${OUTSIDE}:50000`, "SYN_SENT")]) {
    const found = finding(read(WIN_OPEN, WIN_WEB, line), "inbound-3389");
    assert.equal(found.severity, "medium");
    assert.match(found.detail, /could also be this computer connecting out/);
  }
});

test("ports of remote-control tools and trojans count without a line for the open port too", () => {
  for (const port of [5938, 7070, 4899, 5985, 4444]) {
    const result = read(WIN_OPEN, WIN_WEB, win(`192.168.1.20:${port}`, `${OUTSIDE}:51822`, "ESTABLISHED"));
    assert.equal(finding(result, `on-${port}`)?.severity, "medium", String(port));
    assert.deepEqual(read(WIN_OPEN, WIN_WEB, win(`192.168.1.20:${port}`, "142.250.80.46:443", "ESTABLISHED")).ids, [], "going out");
  }
});

test("a visitor from the internet is not hidden behind one from the local network", () => {
  const result = read(win("0.0.0.0:3389", "0.0.0.0:0", "LISTENING"), win("192.168.1.20:3389", "192.168.1.7:51000", "ESTABLISHED"), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.match(finding(result, "inbound-3389").detail, /on the internet \(203\.0\.113\.25\)/);
  assert.match(finding(result, "inbound-3389").action, /Unplug from the internet/);
});

test("Remote Desktop on another port, a session in another language, a login from a named computer", () => {
  assert.equal(finding(read(scan(row("RDP", "port", "3390"), row("CONN", "TCP", "192.168.1.20", "3390", OUTSIDE, "51822", "Established", "1", "x", ""))), "inbound-3390")?.severity, "high");
  for (const word of ["Active", "Aktiv", "Активно", ""]) assert.equal(read(scan(row("SESSION", `rdp-tcp#3  anna  2  ${word}`))).verdict, "alert", word);
  assert.equal(read(scan(row("SESSION", "bob pts/0 2026-12-22 10:00 (host.example.com)"))).verdict, "alert");
  assert.equal(read(scan(row("SESSION", `bob pts/0 2026-12-22 10:00 (${OUTSIDE} via mosh [77])`))).verdict, "alert");
});

test("a login at this computer's own screen is not a login from another address", () => {
  for (const place of [":0", ":0.0", ":1", "tmux(123).%0", "::1", "localhost", "127.0.0.1"]) {
    assert.equal(read(scan(row("SESSION", `bob tty2 2026-12-22 10:00 (${place})`))).verdict, "clear", place);
  }
  assert.equal(read(scan(row("SESSION", "rdp-tcp  65536  Listen"), row("SESSION", "console  anna  1  Active"))).verdict, "clear");
});

test("a stranger on an open port that is not on our list is yellow, in calm words", () => {
  for (const port of [9999, 33890, 445, 4000]) {
    for (const [name, line] of Object.entries(IN)) {
      const open = name === "our scanner" ? scan(row("LISTEN", "TCP", "0.0.0.0", port, "1320", "x", "")) : win(`0.0.0.0:${port}`, "0.0.0.0:0", "LISTENING");
      const result = read(open, line(port).split("\n").find((one) => one.includes("51822")));
      assert.equal(finding(result, `visitor-${port}`)?.severity, "medium", `${name}, ${port}`);
      assert.equal(result.verdict, "review", `${name}, ${port}`);
      assert.match(finding(result, `visitor-${port}`).detail, /internet \(.*normal for games, file sharing/);
    }
  }
  const { text } = read(win("0.0.0.0:9999", "0.0.0.0:0", "LISTENING"), win("192.168.1.20:9999", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.equal(text, "Another computer is connected to this one. Check which program it is connected to.");
  const home = read(WIN_OPEN, WIN_WEB, win("0.0.0.0:445", "0.0.0.0:0", "LISTENING", 4), win("192.168.1.20:445", "192.168.1.7:51000", "ESTABLISHED", 4));
  assert.equal(home.verdict, "clear", "a computer at home");
});

test("a computer that shows only its name is yellow, because the name does not say where it is", () => {
  const desktop = read(win("0.0.0.0:ms-wbt-server", "OLGA-PC:0", "LISTENING"), win("192.168.1.20:ms-wbt-server", "OLGA-LAPTOP:61022", "ESTABLISHED"));
  assert.deepEqual([desktop.verdict, finding(desktop, "inbound-3389").severity], ["review", "medium"]);
  for (const name of ["joes-laptop", "laptop.fritz.box"]) {
    const login = read(scan(row("SESSION", `joe pts/0 2026-12-22 18:58 (${name})`)));
    assert.deepEqual([login.verdict, finding(login, "unix-session").severity], ["review", "medium"], name);
  }
});

test("Autodesk is not ToDesk", () => {
  const program = (name) => read(scan(row("CONN", "TCP", "192.168.1.20", "50500", "142.250.80.46", "443", "Established", "61", name, `C:\\Program Files\\${name}`)));
  assert.equal(program("AutodeskDesktopApp.exe").verdict, "clear");
  assert.deepEqual(program("ToDesk_Service.exe").ids, ["tool-ToDesk"]);
});

// ---- a login through a tunnel, backdoor ports at home, sharing on a Mac

const inside = (program, port, answers = "svchost.exe", from = "127.0.0.1") => [
  row("CONN", "TCP", from, "52000", from, port, "Established", "70", program, ""),
  row("CONN", "TCP", from, port, from, "52000", "Established", "71", answers, ""),
];

test("a program that passes connections on and is connected to this computer's own login port is red", () => {
  for (const [program, port, answers] of [["ngrok.exe", 3389], ["ssh.exe", 3389], ["sshd-sess", 5900, "screensha"], ["cloudflared", 22, "sshd"], ["chisel", 5901, "Xvnc"]]) {
    const result = read(scan(...inside(program, port, answers)));
    const found = finding(result, `inside-${port}`);
    assert.equal(found?.severity, "high", program);
    assert.match(found.title, /^Someone may be using .* through a tunnel$/);
    assert.match(found.detail, /can pass on a connection from another place.*does not show from where/);
    assert.equal(found.evidence.length, 1, "both ends are one connection");
    assert.ok(!result.ids.includes(`inbound-${port}`));
  }
});

test("any other program there is yellow, in every format, and the words leave both possibilities", () => {
  const lines = {
    "our scanner": scan(...inside("abc.exe", 3389)),
    "own address on both sides": scan(...inside("abc.exe", 3389, "svchost.exe", "192.168.1.20")),
    "other Remote Desktop port": scan(row("RDP", "port", "33890"), ...inside("abc.exe", 33890)),
    "ssh to itself": scan(...inside("ssh", 22, "sshd")),
    "Windows netstat": [WIN_OPEN, WIN_WEB, win("127.0.0.1:3389", "127.0.0.1:52000", "ESTABLISHED")].join("\n"),
    "Windows, IPv6": [WIN_OPEN, WIN_WEB, win("[::1]:52000", "[::1]:3389", "ESTABLISHED")].join("\n"),
    "macOS netstat": "tcp4 0 0 *.49152 *.* LISTEN\ntcp4 0 0 127.0.0.1.52000 127.0.0.1.5900 ESTABLISHED",
    ss: "LISTEN 0 1 0.0.0.0:631 0.0.0.0:*\nESTAB 0 0 127.0.0.1:52000 127.0.0.1:22",
  };
  for (const [name, text] of Object.entries(lines)) {
    const result = read(text);
    const found = result.findings.filter((one) => one.severity !== "info");
    assert.deepEqual([result.verdict, found.length, found[0]?.id.startsWith("inside-")], ["review", 1, true], name);
    assert.match(found[0].title, /^This computer is connected to itself over /, name);
    assert.match(found[0].detail, /normal if you set it up yourself.*But a tunnel looks the same/, name);
  }
});

test("the way out through a tunnel, a service that only waits, and ordinary chatter are no findings", () => {
  // ssh -L 5901:... : the tunnel itself answers, so this is a person here who looks at another computer.
  assert.deepEqual(read(scan(...inside("viewer", 5901, "ssh"))).ids, []);
  assert.deepEqual(read(scan(row("LISTEN", "TCP", "127.0.0.1", "5901", "9", "ssh", ""), inside("viewer", 5901)[0])).ids, []);
  assert.deepEqual(read(scan(row("LISTEN", "TCP", "127.0.0.1", "5900", "9", "qemu", ""), ...inside("chrome.exe", 49671, "chrome.exe"))).ids, []);
});

test("a backdoor port on a device in the same network is yellow and calm, on the internet red", () => {
  const to = (address) => finding(read(scan(row("CONN", "TCP", "192.168.1.20", "50500", address, "4444", "Established", "61", "abc.exe", ""))), "badport-4444");
  assert.equal(to("192.168.1.9").severity, "medium");
  assert.match(read(scan(row("CONN", "TCP", "192.168.1.20", "50500", "192.168.1.9", "4444", "Established", "61", "abc.exe", ""))).text, /something is worth checking/);
  assert.match(to("192.168.1.9").detail, /this alone does not mean that something is wrong/);
  assert.equal(to(OUTSIDE).severity, "high");
  assert.equal(to("127.0.0.1"), undefined);
});

test("macOS sharing settings: what is switched on is said, in old and new words", () => {
  const names = { "com.apple.screensharing": "Screen Sharing", "com.openssh.sshd": "Remote Login", "com.apple.RemoteManagement": "Remote Management" };
  for (const [key, name] of Object.entries(names)) {
    for (const on of ["enabled", "false"]) {
      const result = read(scan(row("SHARING", `"${key}" => ${on}`)));
      assert.deepEqual([result.verdict, finding(result, `sharing-${name}`)?.title], ["review", `${name} is switched on`]);
    }
    for (const off of ["disabled", "true"]) assert.equal(read(scan(row("SHARING", `"${key}" => ${off}`))).verdict, "clear");
  }
});

test("normal programs on ports that backdoors like, and your own devices, are yellow and not red", () => {
  const open = (port, program, ...more) => read(scan(row("LISTEN", "TCP", "*", port, "9", program, ""), ...more));
  for (const [port, program] of [[4444, "com.docker.backend.exe"], [1337, "node"], [5900, "launchd"]]) assert.equal(open(port, program).verdict, "review", program);
  for (const [port, program] of [[4444, "abc.exe"], [1337, "bash"], [5900, "winvnc.exe"], [1604, "node"]]) assert.equal(open(port, program).verdict, "alert", program);
  for (const program of ["com.docker.backend.exe", "docker-proxy"]) assert.equal(open(5900, program).verdict, "review", program);
  for (const [port, program] of [[5901, "launchd"], [5900, "node"], [5901, "abc"]]) assert.equal(open(port, program).verdict, "alert", program);
  assert.equal(read(scan(...inside("putty.exe", 23, "tlntsvr.exe"))).verdict, "review");
  assert.equal(read(scan(...inside("ngrok.exe", 23, "tlntsvr.exe"))).verdict, "alert");
  const chat = (program) => read(scan(row("CONN", "TCP", "192.168.1.20", "50500", OUTSIDE, "6697", "Established", "61", program, ""))).verdict;
  assert.deepEqual([chat("hexchat"), chat("svch0st.exe")], ["review", "alert"]);
  const visit = (from) => open(5900, "launchd", row("CONN", "TCP", "2001:db8:1:2::20", "5900", from, "51822", "ESTABLISHED", "9", "screensha", ""));
  assert.match(finding(visit("2001:db8:1:2::77"), "inbound-5900").detail, /local network/);
  assert.deepEqual([visit("2001:db8:1:2::77").verdict, visit("2001:db8:1:3::77").verdict], ["review", "alert"]);
});

test("somebody from the internet on such a port is red, whatever the program is, and is named", () => {
  for (const [port, program] of [[4444, "node.exe"], [1337, "java.exe"], [4444, "com.docker.backend.exe"], [5900, "docker-proxy"]]) {
    const report = (from) => read(scan(row("LISTEN", "TCP", "0.0.0.0", port, "9", program, ""), row("CONN", "TCP", "192.168.1.20", port, from, "51822", "Established", "9", program, "")));
    const stranger = report(OUTSIDE);
    assert.equal(stranger.verdict, "alert", program);
    assert.ok(stranger.findings.some((one) => one.severity === "high" && one.detail.includes(OUTSIDE)), program);
    assert.equal(report("192.168.1.7").verdict, "review", `${program}, from home`);
  }
});

test("a Mac with its own Screen Sharing on: one yellow item without the word VNC, and a stranger there is red", () => {
  const web = "tcp4 0 0 192.168.1.20.50000 142.250.80.46.443 ESTABLISHED";
  const setting = row("SHARING", '"com.apple.screensharing" => enabled');
  const reports = {
    "our scanner": scan(row("LISTEN", "TCP", "*", "5900", "", "?", ""), setting),
    "our scanner as administrator": scan(row("LISTEN", "TCP", "*", "5900", "1", "launchd", ""), setting),
    netstat: `tcp4 0 0 *.5900 *.* LISTEN\n${web}`,
  };
  for (const [name, text] of Object.entries(reports)) {
    const result = read(text);
    const raw = name === "netstat";
    assert.deepEqual([result.verdict, result.findings.map((one) => one.title)], ["review", [`Screen Sharing ${raw ? "seems to be on" : "is switched on"}`]], name);
    assert.equal(/are both off there, another program uses this port/.test(result.findings[0].action), raw, name);
    assert.doesNotMatch(JSON.stringify(result.findings), /VNC/, name);
  }
  const login = read(scan(row("LISTEN", "TCP", "*", "22", "", "?", ""), row("SHARING", '"com.openssh.sshd" => enabled')));
  assert.deepEqual(login.findings.map((one) => one.title), ["Remote Login is switched on"]);
  const stranger = read(reports.netstat, `tcp4 0 0 192.168.1.20.5900 ${OUTSIDE}.51822 ESTABLISHED`);
  assert.deepEqual([stranger.verdict, finding(stranger, "inbound-5900").title], ["alert", "Someone is connected to this computer over Screen Sharing"]);
  assert.equal(read("tcp 0 0 0.0.0.0:5900 0.0.0.0:* LISTEN", "tcp 0 0 192.168.1.20:50000 142.250.80.46:443 ESTABLISHED").verdict, "alert", "Linux");
});

test("a stranger on a backdoor port, in a report that does not show open ports", () => {
  const result = read(win("192.168.1.20:4444", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.equal(result.verdict, "review");
  assert.match(result.text, /^Another computer is connected to this one\./);
  assert.match(finding(result, "on-4444").detail, /203\.0\.113\.25/);
});

test("a remote-control app is found by a connection inside the computer, which is not written out", () => {
  const conn = (port) => read(scan(row("CONN", "TCP", "127.0.0.1", "52000", "127.0.0.1", port, "Established", "70", "AnyDesk.exe", "")));
  assert.deepEqual(finding(conn("49672"), "tool-AnyDesk").evidence, ["AnyDesk.exe is running"]);
  assert.match(finding(conn("3389"), "tool-AnyDesk").evidence[0], /127\.0\.0\.1:3389/);
});

test("the commands we name when we could not read a text give text that we can read", () => {
  const { text } = read("hello");
  const commands = {
    "netstat -ano (Windows)": ["windows-netstat", win("0.0.0.0:3389", "0.0.0.0:0", "LISTENING")],
    "netstat -an (Mac)": ["macos-netstat", "tcp4 0 0 *.22 *.* LISTEN"],
    "ss -tunap (Linux)": ["ss", 'tcp LISTEN 0 128 0.0.0.0:22 0.0.0.0:* users:(("sshd",pid=1,fd=3))'],
  };
  for (const [command, [format, output]] of Object.entries(commands)) {
    assert.ok(text.includes(command), command);
    const result = read(output);
    assert.deepEqual([result.format, result.listening], [format, 1], command);
  }
});

test("one is not many", () => {
  assert.deepEqual([0, 1, 2].map((n) => counted(n, "open port")), ["0 open ports", "1 open port", "2 open ports"]);
  assert.equal(counted(1, "internet address", "internet addresses"), "1 internet address");
});

test("a Mac cuts long IPv6 addresses, so two that look the same are not one computer", () => {
  const result = read("tcp6 0 0 *.5900 *.* LISTEN", "tcp6 0 0 2001:db8:1:2.5900 2001:db8:1:2.51822 ESTABLISHED");
  assert.match(finding(result, "inbound-5900").detail, /local network/);
});

test("when Windows does not give the list of administrators, the report says so", () => {
  const result = read(scan(row("INFO", "admins", "unknown")));
  assert.deepEqual([result.verdict, result.ids], ["clear", ["admins-unknown"]]);
});

// ---- the report is in another language or form

test("our scanner on an old, translated Windows: the state word is copied as it is", () => {
  const live = (state) => read(scan(row("LISTEN", "TCP", "0.0.0.0", "3389", "1320", "svchost.exe", ""), row("CONN", "TCP", "192.168.1.20", "3389", OUTSIDE, "51822", state, "1320", "svchost.exe", "")));
  for (const state of ["ESTABLISHED", "Established", "HERGESTELLT", "CONNEXION ÉTABLIE", "???"]) assert.equal(live(state).verdict, "alert", state);
  assert.match(finding(live("???"), "inbound-3389").detail, /may already have ended/);
  for (const state of ["CLOSE_WAIT", "SCHLIESSEN_WARTEN"]) assert.equal(finding(live(state), "inbound-3389"), undefined, state);
});

test("translated Windows: open ports and connections are read", () => {
  const german = read("  Proto  Lokale Adresse  Remoteadresse  Status  PID", win("0.0.0.0:3389", "0.0.0.0:0", "ABHÖREN"), win("[::]:3389", "[::]:0", "ABHÖREN"), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "HERGESTELLT"));
  assert.deepEqual([german.listening, german.connections, german.verdict], [2, 1, "alert"]);
  assert.match(finding(german, "inbound-3389").detail, /is logged in/);
  // Any other word, also one with broken letters.
  for (const [open, live] of [["ПРОСЛУХОВУВАННЯ", "ВСТАНОВЛЕНО"], ["ABH\uFFFDREN", "???"], ["À L'ÉCOUTE", "CONNEXION ÉTABLIE"]]) {
    const result = read(win("0.0.0.0:3389", "0.0.0.0:0", open), win("192.168.1.20:3389", `${OUTSIDE}:51822`, live));
    assert.deepEqual([result.listening, result.connections, result.verdict], [1, 1, "alert"], open);
    assert.match(finding(result, "inbound-3389").detail, /may already have ended/);
  }
});

test("connections that have ended are not live, in any language", () => {
  for (const line of [win("192.168.1.20:3389", `${OUTSIDE}:51822`, "TIME_WAIT", 0), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "WARTEND", 0), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "ЧАС_ОЧІКУВАННЯ", 0),
    win("192.168.1.20:3389", `${OUTSIDE}:51822`, "SCHLIESSEN_WARTEN"), win("192.168.1.20:3389", `${OUTSIDE}:51822`, "CLOSE_WAIT")]) {
    const result = read(WIN_OPEN, WIN_WEB, line);
    assert.deepEqual([result.connections, result.verdict, result.gaps.includes("lines")], [1, "clear", false], line);
  }
});

test("port names instead of numbers", () => {
  const people = {
    lsof: ["launchd 1 root 7u IPv6 0x1 0t0 TCP *:ssh (LISTEN)", `sshd 9 root 3u IPv4 0x2 0t0 TCP mac.lan:ssh->${OUTSIDE}:51822 (ESTABLISHED)`],
    ss: ["LISTEN 0 128 0.0.0.0:ssh 0.0.0.0:*", `ESTAB 0 0 192.168.1.20:ssh ${OUTSIDE}:51822`],
    linux: ["tcp 0 0 0.0.0.0:ssh 0.0.0.0:* LISTEN", `tcp 0 0 box:ssh ${OUTSIDE}:51822 ESTABLISHED`],
    mac: ["tcp4 0 0 *.ssh *.* LISTEN", `tcp4 0 0 mac.ssh ${OUTSIDE}.51822 ESTABLISHED`],
    windows: [win("0.0.0.0:ssh", "PC:0", "LISTENING"), win("192.168.1.20:ssh", "somewhere:51822", "ESTABLISHED")],
  };
  for (const [name, lines] of Object.entries(people)) {
    const result = read(...lines);
    // Windows shortens names from the internet to one word, so "somewhere" can be next door too.
    assert.equal(result.verdict, name === "windows" ? "review" : "alert", name);
    assert.ok(result.ids.includes("inbound-22") && result.ids.includes("listen-SSH remote login"), name);
  }
  assert.match(finding(read(...people.windows), "inbound-22").detail, /^Another computer \(somewhere\)/);
  notClear(read("LISTEN 0 128 0.0.0.0:strange-name 0.0.0.0:*", "ESTAB 0 0 192.168.1.20:50000 142.250.80.46:https"), "port-names");
});

test("program names that lsof shortens to 9 letters", () => {
  for (const name of ["TeamViewe", "ScreenCon", "SimpleHel", "remoting_", "cloudflar", "GoToAssis"]) {
    const result = read(`${name} 501 root 7u IPv4 0x1 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)`);
    assert.ok(result.ids.some((id) => id.startsWith("tool-")), name);
  }
  assert.deepEqual(read("Cloudflar 501 root 7u IPv4 0x1 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)").ids, []);
});

test("a scanner report without its first line, or with spaces for tabs", () => {
  const open = row("LISTEN", "TCP", "0.0.0.0", "3389", "1260", "svchost.exe", "");
  const live = row("CONN", "TCP", "192.168.1.20", "3389", OUTSIDE, "51822", "Established", "1260", "svchost.exe", "");
  assert.equal(read(open, live).verdict, "alert");
  assert.equal(analyze(scan(open, live).replace(/\t/g, " ")).verdict, "alert");
});

test("a file written by PowerShell (UTF-16)", () => {
  const text = "\uFFFD\uFFFD" + [...win("0.0.0.0:3389", "0.0.0.0:0", "LISTENING")].map((letter) => `${letter}\0`).join("");
  assert.ok(read(text).ids.includes("listen-Remote Desktop (RDP)"));
});

// ---- the report does not show everything

test("no lines about open doors: not all clear, and how to get a full report", () => {
  for (const line of [WIN_WEB, "ESTAB 0 0 192.168.1.20:50000 142.250.80.46:443", "tcp4 0 0 192.168.1.20.50000 142.250.80.46.443 ESTABLISHED"]) {
    const result = read(line);
    notClear(result, "no-listen");
    assert.equal(result.title, "We can't say all clear");
    assert.match(result.text, /we do not know which doors are open/);
    assert.match(result.text, /^For a full check, run our free scanner\. It needs no password\./);
  }
});

test("other reports that do not show everything", () => {
  notClear(read(WIN_OPEN), "no-conns");
  notClear(read("#PACKETCHECK v1 os=windows date=x"), "no-listen");
  notClear(read(scan().split("\n").slice(0, -1).join("\n")), "cut");
  notClear(read(scan().split("\n").slice(3).join("\n")), "cut"); // copied without its first lines
  notClear(read(WIN_OPEN, WIN_WEB, `  TCP    192.168.1.20:3389    ${OUTSIDE}:51822`, "ESTABLISHED    1320"), "lines");
  notClear(read(scan("CONN\tTCP\t192.168.1.20\t33")), "lines");
  notClear(read(scan(win("0.0.0.0:3389", "0.0.0.0:0", "LISTENING"))), "lines"); // netstat pasted under our report
  notClear(read("rapportd 501 anna 7u IPv4 0x1 0t0 TCP *:49152 (LISTEN)", "Safari 502 anna 7u IPv4 0x1 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)"), "own-only");
});

test("our own report: every line that was changed on the way counts as not read", () => {
  const live = row("CONN", "TCP", "192.168.1.20", "3389", OUTSIDE, "51822", "Established", "1320", "svchost.exe", "");
  const changed = {
    quoted: `> ${live}`, bullet: `• ${live}`, indented: ` ${live}`, "other letters": live.replace("CONN", "Conn"),
    "left out": "[... 41 lines left out ...]", "two lines in one": `INFO\tx\ty ${live}`,
    "startup entry on two lines": `${row("AUTORUN", "HKCU", "Updater")}\npowershell -w hidden -enc SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoA`,
    "login on two lines": `SESSION\tjoe pts/0 2026-12-22 18:58\n(${OUTSIDE})`,
  };
  for (const [name, lines] of Object.entries(changed)) {
    const result = read(scan(lines));
    assert.ok(result.gaps.includes("lines"), name);
    notClear(result);
  }
  notClear(read(scan().split("\n").filter((line) => !line.startsWith("CONN")).join("\n")), "no-conns");
  assert.equal(read(scan(row("SSHKEYS", "/home/anna/.ssh/authorized_keys", "1"), "", "  ")).verdict, "clear");
  notClear(read(WIN_OPEN, WIN_WEB, "LocalAddress LocalPort RemoteAddress RemotePort State", `192.168.1.20   3389      ${OUTSIDE}   51822      Established`), "lines");
});

test("our scanner without administrator rights: green with one honest sentence, but not when its older version left out connections", () => {
  const all = [row("INFO", "connections", "all"), row("LISTEN", "TCP", "*", "631", "", "?", "")];
  const report = (os, elevated, more = []) => read(scan(row("INFO", "elevated", elevated), ...more).replace("os=windows", `os=${os}`).replace("Windows", { darwin: "macOS 26.1", linux: "Ubuntu 24.04" }[os] ?? "Windows"));
  for (const os of ["darwin", "linux"]) {
    notClear(report(os, "0"), "own-only");
    assert.match(report(os, "0").text, /^For a full check, download the newest scanner and run it again\. .*older version of our scanner/);
    assert.doesNotMatch(report(os, "0").text, /sudo/);
    assert.equal(report(os, "1").verdict, "clear");
    const newest = report(os, "0", all);
    assert.deepEqual([newest.verdict, newest.gaps, newest.title], ["clear", ["some-names"], "No remote access spotted"]);
    assert.match(newest.text, /Without administrator rights it cannot name programs of the system or of another user/);
    const visited = report(os, "0", [...all, row("CONN", "TCP", "192.168.1.20", "22", OUTSIDE, "51822", "ESTABLISHED", "", "?", "")]);
    assert.equal(visited.verdict, "alert");
    assert.match(finding(visited, "inbound-22").evidence[0], /^unknown program /);
  }
  assert.equal(report("windows", "0").verdict, "clear");
});

test("without an all clear, the next step comes first and the reasons after it", () => {
  assert.match(read(WIN_WEB).text, /^For a full check, run our free scanner\. .*We found no remote access .* we do not know which doors are open/);
});

test("no message asks for sudo or a password: a stranger on the phone does that", () => {
  const texts = ["ss -tn", "ss -tunap", "Linux netstat", "Linux netstat, IPv4 in IPv6", "lsof", "macOS netstat", "our scanner"].map((name) => read(IN[name](3389)).text);
  texts.push(read("Safari 502 anna 7u IPv4 0x1 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)").text, read("hello").text, read("").text);
  for (const text of texts) assert.doesNotMatch(text.replace("It needs no password.", ""), /sudo|password/i, text);
});

test("a finding stays first, and what is missing is still said", () => {
  const result = read(win("192.168.1.20:3389", `${OUTSIDE}:51822`, "ESTABLISHED"));
  assert.match(result.text, /^At least one finding .* we do not know which doors are open/);
});

test("text that cannot be read never looks clean, and an empty box is only empty", () => {
  for (const text of ["hello", "0.0.0.0  3389 0.0.0.0 0 Listen", "Feb 03 10:12:01 server sshd[1]: Failed password for root from 192.0.2.1", win("192.168.1.20:3389", `${OUTSIDE}:51822`, "TIME_WAIT", 0)]) {
    const result = read(text);
    assert.deepEqual([result.verdict, result.title], ["empty", "We could not read this"], text);
    assert.match(result.text, /does not mean the computer is clean/);
  }
  assert.equal(read("", "  ").title, "Nothing to check yet");
});

test("odd text does not freeze the page", () => {
  const start = performance.now();
  for (const piece of [":", ".", "1.", "a", "*", "]", "(", ">", "->", " "]) {
    for (const start of ["", "tcp ", "CONN TCP "]) {
      read(start + piece.repeat(100_000));
      condenseForAI(start + piece.repeat(100_000));
    }
  }
  assert.ok(performance.now() - start < 5000);
});

// ---- no new false alarms

test("full, normal reports stay green", () => {
  const clean = {
    windows: ["Active Connections", "  Proto  Local Address  Foreign Address  State  PID", WIN_OPEN, WIN_WEB, win("[::]:445", "[::]:0", "LISTENING", 4), win("127.0.0.1:49671", "127.0.0.1:49672", "ESTABLISHED", 77),
      win("192.168.1.20:50001", "142.250.80.46:443", "TIME_WAIT", 0), "  UDP    0.0.0.0:5353    *:*    2216", "  UDP    [::1]:1900    *:*    2216"],
    "windows -b": [WIN_OPEN, "  RpcSs", " [svchost.exe]", WIN_WEB, " [chrome.exe]", "  UDP    0.0.0.0:5353    *:*    2216", " [chrome.exe]"],
    mac: ["Active Internet connections (including servers)", "Proto Recv-Q Send-Q  Local Address  Foreign Address  (state)", "tcp4 0 0 *.49152 *.* LISTEN", "tcp6 0 0 fe80::1%lo0.1024 fe80::1%lo0.1025 ESTABLISHED",
      "tcp4 0 0 192.168.1.20.50000 142.250.80.46.443 ESTABLISHED", "tcp4 0 0 192.168.1.20.50001 142.250.80.46.443 TIME_WAIT", "tcp4 0 0 *.* *.* CLOSED", "udp4 0 0 *.5353 *.*", "icm6 0 0 *.* *.*", "Active LOCAL (UNIX) domain sockets"],
    linux: ["Active Internet connections (servers and established)", "tcp 0 0 127.0.0.53:53 0.0.0.0:* LISTEN 700/systemd-resolve", "tcp 0 0 192.168.1.20:50000 142.250.80.46:443 ESTABLISHED 900/firefox", "tcp6 0 0 :::631 :::* LISTEN 800/cupsd", "udp 0 0 0.0.0.0:68 0.0.0.0:* 650/dhclient", "raw6 0 0 :::58 :::* 7 600/NetworkManager"],
    ss: ["Netid State Recv-Q Send-Q Local Address:Port Peer Address:Port Process", 'udp UNCONN 0 0 127.0.0.53%lo:53 0.0.0.0:* users:(("systemd-resolve",pid=7,fd=1))', 'tcp LISTEN 0 4096 [::1]:631 [::]:* users:(("cupsd",pid=8,fd=1))', 'tcp ESTAB 0 0 192.168.1.20:50000 142.250.80.46:443 users:(("firefox",pid=9,fd=1))', "tcp TIME-WAIT 0 0 192.168.1.20:50001 142.250.80.46:443", "tcp FIN-WAIT-1 0 1 192.168.1.20:50002 142.250.80.46:443"],
    "lsof with sudo": ["COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME", "launchd 1 root 7u IPv6 0x1 0t0 TCP *:49152 (LISTEN)", "Safari 502 anna 7u IPv4 0x1 0t0 TCP 192.168.1.20:50000->142.250.80.46:443 (ESTABLISHED)", "Safari 502 anna 8u IPv4 0x1 0t0 TCP 192.168.1.20:50001->142.250.80.46:443 (CLOSE_WAIT)", "mDNSRespo 300 root 7u IPv4 0x1 0t0 UDP *:5353"],
    "our scanner": [scan(row("RDP", "enabled", "0"), row("AV", "defender_realtime", "1"), row("AUTORUN", "HKCU", "OneDrive", "C:\\Program Files\\OneDrive.exe"))],
  };
  for (const [name, lines] of Object.entries(clean)) {
    const result = read(...lines);
    assert.deepEqual([result.verdict, result.ids, result.gaps.filter((gap) => gap !== "no-programs")], ["clear", [], []], name);
    assert.equal(result.title, "No remote access spotted", name);
    // netstat -ano has no program names, so nothing may be said about remote-control apps.
    if (result.gaps.includes("no-programs")) assert.match(result.text, /does not name the programs/, name);
  }
});

test("the sample reports give the same findings as before", () => {
  const sample = read(SAMPLE_WINDOWS_NETSTAT);
  assert.deepEqual(sample.ids, ["badport-4444", "listen-Remote Desktop (RDP)", "listen-AnyDesk"]);
  assert.deepEqual([sample.listening, sample.connections, sample.verdict], [6, 5, "alert"]);
  const demo = read(readFileSync(new URL("../../../../marketing/video/demo-report.txt", import.meta.url), "utf8"));
  assert.deepEqual(demo.ids, [
    "badport-4444", "oddplace-c:\\users\\ruth\\appdata\\local\\temp\\svchost32.exe", "tool-UltraViewer", "autorun-WinUpdateHelper",
    "listen-Remote Desktop (RDP)", "rdp-on", "admins",
  ]);
  assert.deepEqual(demo.gaps, []);
});
