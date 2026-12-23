// Only a test, never for main. node check.mjs <folder>: checks what run.ps1 left there, with the checker of the site.
// The log of a public repo can be read by others, so it prints counts and results: no names, no addresses.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "./analyze.ts";
import { verdictText } from "./verdict.ts";

// The version of packetcheck-scan.ps1 that this test is about.
const SHA256 = "4eb36738ff5d6f11eee3638c1416a09968deee9a5fe38dfb349d8c755a1d687c";
const RUNS = {
  blocked: "all names are held open, Windows PowerShell 5.1", held: "the old report is held open, Windows PowerShell 5.1",
  file: "downloaded file, Windows PowerShell 5.1", line: "short line, Windows PowerShell 5.1", "old-way": "old way, Windows PowerShell 5.1", ps7: "downloaded file, PowerShell 7",
  "no-tasks": "the list of tasks brings no data, Windows PowerShell 5.1", "no-conns": "the list of connections brings no data, Windows PowerShell 5.1",
};
// What the window must name when a step brings no data.
const MISSING = { "no-tasks": "scheduled tasks", "no-conns": "open ports, live connections" };

const folder = process.argv[2];
const get = (name) => (existsSync(join(folder, name)) ? readFileSync(join(folder, name), "utf8").replace(/\0/g, "").replace(/^[\uFEFF\uFFFD]+/, "") : undefined);
const count = { OK: 0, WRONG: 0, "?": 0 };
const summary = [];
const print = (text) => {
  console.log(text);
  summary.push(text);
};
let part = "";
const say = (ok, text) => {
  const word = ok === null ? "?" : ok ? "OK" : "WRONG";
  count[word] += 1;
  print(`  ${word.padEnd(5)} ${text}`);
  if (word !== "OK") console.log(`::${word === "?" ? "warning" : "error"}::${part}: ${text}`);
};
const head = (text) => {
  part = text;
  print(`\n${text}`);
};

head("The test itself");
const own = JSON.parse(get("own.json") ?? "null");
say(get("sha256.txt")?.trim().toLowerCase() === SHA256, "it is the right version of the scanner");
say(!!own, "all runs came to an end");
say(own?.before === "CloseWait" && own?.after === "CloseWait", "our own closing connection was there from the first run to the last");
say(own?.stillOpen === false, "our own port is closed again");
say(own?.accountGone === true, "the temporary account of the normal user is removed again");

const reports = {};
for (const as of ["admin", "user"]) {
  const who = as === "admin" ? "Administrator" : "Normal user";
  if (as === "user" && !Object.keys(RUNS).some((run) => get(`user-${run}.console.txt`) !== undefined)) {
    head(who);
    say(null, `NOT TESTED: this machine did not let us start a program as a normal user. ${(get("user-error.txt") ?? "").trim().split("\n")[0]}`);
    continue;
  }
  head(`${who}: rule for scripts`);
  say(get(`${as}-rule.txt`)?.trim() === "Restricted", "script files are not allowed, like on a new home PC, so only the exception for one run lets the scanner start");
  if (as === "user" && get("user-error.txt")) say(false, get("user-error.txt").trim().split("\n")[0]);

  for (const [run, words] of Object.entries(RUNS)) {
    head(`${who}: ${words}`);
    const consoleText = get(`${as}-${run}.console.txt`) ?? "";
    const errors = (get(`${as}-${run}.errors.txt`) ?? "").trim();
    // PowerShell can write its progress bar there. That is not an error.
    const onlyProgress = errors.startsWith("#< CLIXML") && !/S="Error"/.test(errors);
    const problem = get(`${as}-${run}.problem.txt`)?.trim().split("\n")[0];
    say(!problem, problem ? `did not run to the end: ${problem}` : "started, and finished within 3 minutes");
    // The strict rule can also stop a start file (profile) that GitHub has on its machines.
    const onlyProfile = /profile\.ps1/i.test(errors) && !/packetcheck-scan|Invoke-Expression/.test(errors);
    say(!errors || onlyProgress || (onlyProfile ? null : false), onlyProfile ? "red text, but only about a start file of this machine" : "the window has no red error text");
    if (errors && !onlyProgress) console.log(errors.split("\n").slice(0, 15).join("\n"));
    const steps = [1, 2, 3, 4, 5, 6].filter((n) => consoleText.includes(`[${n}/6]`)).length;
    say(steps === 6 && /Done in [\d.,]+ s\./.test(consoleText), `the window shows all steps (${steps} of 6) and "Done in"`);

    // The window breaks long lines, so compare without spaces.
    const window = consoleText.replace(/\s/g, "");
    const named = window.match(/Couldnotbechecked:(.*?)\.Sowecan'tsayallclearhere/)?.[1];
    if (MISSING[run]) {
      say(named !== undefined && named.includes(MISSING[run].replace(/\s/g, "")), `the window says that this could not be checked: ${MISSING[run]}`);
      say(!window.includes("Noobviousremoteaccess"), 'the window does not say "No obvious remote access spotted"');
    } else say(named === undefined || null, "every step brought data");

    const text = get(`${as}-${run}.txt`);
    if (run === "held") say(get(`${as}-held.held.txt`)?.trim() === "1 held, 0 changed", "the old report is unchanged");
    if (run === "blocked") {
      say(get(`${as}-blocked.held.txt`)?.trim() === "9 held, 0 changed", "all 9 old reports are unchanged");
      say(text === undefined && !consoleText.includes("Report saved to:") && consoleText.includes("The report could not be saved"), "nothing is saved, and the window says so");
      say(!/Open the file above/.test(consoleText), "the window does not send people to a file that is not there");
      continue;
    }
    say(text !== undefined, "a new report is on the Desktop");
    const name = get(`${as}-${run}.name.txt`)?.trim();
    // A long path can go over two lines in the window.
    say(!!name && consoleText.replace(/\s/g, "").includes(`\\${name}`), `the window names the new file${/^packetcheck-report(-\d)?\.txt$/.test(name) ? ` (${name})` : ""}`);
    if (run === "held") say(name === "packetcheck-report-2.txt", "it has the next name");
    if (text === undefined) continue;
    const rows = text.split(/\r?\n/).filter(Boolean).map((line) => line.split("\t"));
    const of = (kind, key) => rows.filter((row) => row[0] === kind && (!key || row[1] === key));
    reports[`${as}-${run}`] = of;
    print(`        ${of("INFO", "os")[0]?.[2] ?? "Windows without a name"}`);
    const last = rows.at(-1);
    say(/^#PACKETCHECK v1 os=windows/.test(text) && last[0] === "INFO" && last[1] === "seconds", "the report has its first and its last line");
    say(of("INFO", "elevated")[0]?.[2] === (as === "admin" ? "1" : "0"), `the scanner knows that this is ${as === "admin" ? "an administrator" : "a normal user"}`);

    if (MISSING[run]) {
      const result = analyze(text);
      const gap = run === "no-tasks" ? "unchecked" : "no-listen";
      say(result.verdict !== "clear" && result.gaps.includes(gap), `the checker of the site does not say "all clear" (${result.verdict}, gaps: ${result.gaps.join(", ")})`);
      continue;
    }

    const listen = of("LISTEN");
    const conns = of("CONN");
    const withName = [...listen.map((row) => row[5]), ...conns.map((row) => row[8])].filter(Boolean).length;
    say(listen.length > 1 && conns.length > 1, `${listen.length} open ports, ${conns.length} live connections, ${withName} of ${listen.length + conns.length} with a program name`);
    say(listen.some((row) => row[3] === String(own?.port) && /^powershell/i.test(row[5])), "our own open port is there, with the name of its program");
    say(conns.some((row) => row[3] === String(own?.live) && row[6] === "Established"), "our own live connection is there");
    say(!conns.some((row) => row[3] === String(own?.closing) || row[5] === String(own?.closing)), "our own closing connection is left out");
    say(of("RDP", "enabled").length === 1, "Remote Desktop setting read");
    say(of("SERVICE").length > 0, `${of("SERVICE").length} services (Windows always has at least TermService)`);
    say(of("SESSION").length > 0 || null, `${of("SESSION").length} sessions`);
    say(of("AUTORUN").length + of("TASK").length > 0 || null, `${of("AUTORUN").length} autostarts, ${of("TASK").length} tasks`);
    say(of("ADMIN").length > 0 && !of("INFO", "admins").length, `${of("ADMIN").length} administrator accounts`);
    say(of("AV", "defender_realtime").length === 1 || null, "Defender status read");

    const result = analyze(text);
    say(result.format === "packetcheck" && !result.gaps.some((gap) => ["unreadable", "cut", "lines", "part-list"].includes(gap)), `the checker of the site can read it (gaps: ${result.gaps.join(", ") || "none"})`);
    print(`        The site would say: "${verdictText(result).title}" (${result.verdict}), findings: ${result.findings.map((one) => `${one.severity} ${one.id.split("-")[0]}`).join(", ") || "none"}`);
  }
}

for (const as of ["admin", "user"]) {
  const [file, oldWay] = [reports[`${as}-file`], reports[`${as}-old-way`]];
  if (!file || !oldWay) continue;
  head(`${as === "admin" ? "Administrator" : "Normal user"}: the three parts we could only read until now`);
  const exclusions = file("AV", "exclusion");
  if (as === "admin") {
    say(exclusions.some((row) => /N\/A/.test(row[2])) ? false : exclusions.length > 0 || null, `Defender exclusions: ${exclusions.length} (GitHub sets some on its machines)`);
  } else {
    say(exclusions.length === 0, "Defender exclusions: nothing shown to a normal user, and no note from Windows taken for one");
  }
  const names = (of) => of("ADMIN").map((row) => row[1].split("\\").pop().toLowerCase()).sort().join();
  say(names(oldWay) !== "" && names(oldWay) === names(file), "administrator accounts: the old way finds the same names");
  const states = oldWay("CONN").map((row) => row[6]);
  const known = states.filter((state) => /^(Established|SynSent)$/.test(state)).length;
  say(states.length > 0 && known >= states.length * 0.8, `old way: ${known} of ${states.length} connections have their state looked up in Windows`);
  say(!states.some((state) => /wait|clos|ack|syn_?rec/i.test(state)), "old way: closing connections are left out");
}

part = "Result";
print(`\nRESULT: ${count.WRONG ? `${count.WRONG} WRONG` : "nothing wrong"}, ${count["?"]} to look at, ${count.OK} OK`);
console.log(`::notice::${process.env.RUNNER_NAME ? "" : "local: "}${count.WRONG} wrong, ${count["?"]} to look at, ${count.OK} OK`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${summary.join("\n")}\n\`\`\`\n`);
process.exitCode = count.WRONG ? 1 : 0;
