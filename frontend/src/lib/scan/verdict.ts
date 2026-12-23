import type { Gap, ScanResult, SourceFormat } from "./analyze.ts";

// The words above the findings. "All clear" is said only about a report that shows everything the rules need.

const COMMAND: Partial<Record<SourceFormat, string>> = {
  "windows-netstat": "netstat -ano",
  "macos-netstat": "netstat -an",
  "linux-netstat": "sudo netstat -tunap",
  ss: "sudo ss -tunap",
  lsof: "sudo lsof -i -n -P",
};

const GAP_TEXT: Record<Exclude<Gap, "unreadable" | "no-programs" | "some-names">, string> = {
  "no-listen": "It has no lines about open doors (LISTEN), so we do not know which doors are open.",
  "no-conns": "It has no live connections, so we do not know if someone is connected right now.",
  cut: "Its first or last lines are missing, so a part of the report is probably missing too.",
  "part-list": "The computer did not give its whole list of connections, so some may be missing.",
  lines: "Some of its lines could not be read.",
  "port-names": "It shows some open doors by a name we do not know instead of a number.",
  "own-only": "It was made without sudo, so connections of the system and of other users are missing.",
};

const OLD_SCANNER = "It comes from an older version of our scanner, which leaves out connections of the system and of other users.";

export function verdictText({ verdict, findings, gaps, format }: ScanResult): { title: string; text: string } {
  const old = format === "packetcheck" && gaps.includes("own-only");
  const missing = gaps.flatMap((gap) => (gap === "unreadable" || gap === "no-programs" || gap === "some-names" ? [] : gap === "own-only" && old ? OLD_SCANNER : GAP_TEXT[gap]));
  const command = COMMAND[format];
  const full =
    format === "packetcheck"
      ? old
        ? "For a full check, download the newest scanner and run it again."
        : "For a full check, run our scanner again and paste the whole report."
      : `For a full check, run our free scanner or paste everything that ${command} shows.`;
  const partial = missing.length > 0 ? ` ${full} This report does not show everything. ${missing.join(" ")}` : "";

  if (verdict === "empty") {
    return gaps.includes("unreadable")
      ? {
          title: "We could not read this",
          text: "We found no connections or open doors that we can read in this text. That does not mean the computer is clean. Run our free scanner, or paste everything that netstat -ano (Windows), netstat -an (Mac) or ss -tunap (Linux) shows.",
        }
      : { title: "Nothing to check yet", text: "Paste the scanner report, or the output of netstat -ano, ss -tunap or lsof -i -n -P." };
  }
  if (verdict === "alert") {
    return {
      title: "Signs of remote access",
      text: `At least one finding points to someone who can reach this computer. Read the red items first.${partial}`,
    };
  }
  if (verdict === "review" && findings.some((finding) => finding.severity === "medium")) {
    const doors = findings.some((finding) => finding.severity === "medium" && /^(listen|inbound|rdp|sharing|tool|relay|svc|unix|autorun-tool)-/.test(finding.id));
    const others = findings.some((finding) => finding.severity === "medium" && !finding.id.startsWith("visitor-"));
    if (findings.some((finding) => finding.id.startsWith("visitor-"))) {
      return {
        title: "Worth a closer look",
        text: `Another computer is connected to this one. Check which program it is connected to.${others ? " Then look at the other yellow items." : ""}${partial}`,
      };
    }
    return {
      title: "Worth a closer look",
      text: `Nothing clearly malicious, but ${doors ? "some remote-access doors are open. Close the ones you don't use." : "something is worth checking. Look at the yellow items."}${partial}`,
    };
  }
  if (verdict === "review") {
    return { title: "We can't say all clear", text: `${full} We found no remote access in the lines we could read, but this report does not show everything. ${missing.join(" ")}` };
  }
  return {
    title: "No remote access spotted",
    text: gaps.includes("no-programs")
      ? "No open remote-login doors or backdoor connections in this snapshot. It does not name the programs, so a remote-control app could still be running: our free scanner looks for those too."
      : `No open remote-login doors, remote-control tools or backdoor connections in this snapshot.${
          gaps.includes("some-names") ? " For some open doors or connections the scanner found no program name. Without administrator rights it cannot name programs of the system or of another user." : ""
        }`,
  };
}
