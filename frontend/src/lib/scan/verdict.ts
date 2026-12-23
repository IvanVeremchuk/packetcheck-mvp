import type { Gap, ScanResult } from "./analyze.ts";

// The words above the findings. "All clear" is said only about a report that shows everything the rules need.

const GAP_TEXT: Record<Exclude<Gap, "unreadable" | "no-programs" | "some-names" | "unchecked">, string> = {
  "no-listen": "It has no lines about open doors (LISTEN), so we do not know which doors are open.",
  "no-conns": "It has no live connections, so we do not know if someone is connected right now.",
  cut: "Its first or last lines are missing, so a part of the report is probably missing too.",
  "part-list": "The computer did not give its whole list of connections, so some may be missing.",
  lines: "Some of its lines could not be read.",
  "port-names": "It shows some open doors by a name we do not know instead of a number.",
  "own-only": "It shows only your own programs, so connections of the system and of other users are missing.",
};

const OLD_SCANNER = "It comes from an older version of our scanner, which leaves out connections of the system and of other users.";

/** Findings about another computer that is connected right now, on a port that is not for logging in. */
const VISITOR = /^(visitor|on)-/;

export const counted = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A line break in the text starts a new paragraph. */
export function verdictText({ verdict, findings, gaps, format, unchecked }: ScanResult): { title: string; text: string } {
  const old = format === "packetcheck" && gaps.includes("own-only");
  const missing = gaps.flatMap((gap) => (gap === "unreadable" || gap === "no-programs" || gap === "some-names" ? [] : gap === "unchecked" ? `The scanner could not check: ${unchecked}.` : gap === "own-only" && old ? OLD_SCANNER : GAP_TEXT[gap]));
  const full =
    format === "packetcheck"
      ? old
        ? "For a full check, download the newest scanner and run it again."
        : gaps.includes("part-list")
          ? "For a full check, run our scanner again. If you see this message again, this computer does not show us every connection, so we can't say all clear here. Ask someone you know and trust, not someone who called you, to check it."
          : gaps.includes("unchecked")
            ? "For a full check, run our scanner again. If you see this message again, this computer does not let us check everything, so we can't say all clear here. Ask someone you know and trust, not someone who called you, to check it."
            : "For a full check, run our scanner again and paste the whole report."
      : "For a full check, run our free scanner. It needs no password.";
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
    const others = findings.some((finding) => finding.severity === "medium" && !VISITOR.test(finding.id));
    if (findings.some((finding) => VISITOR.test(finding.id))) {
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
    return { title: "We can't say all clear", text: `${full}${gaps.includes("part-list") || gaps.includes("unchecked") ? "\n" : " "}We found no remote access in the lines we could read, but this report does not show everything. ${missing.join(" ")}` };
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
