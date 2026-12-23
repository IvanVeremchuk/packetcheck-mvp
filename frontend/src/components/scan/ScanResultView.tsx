import Link from "next/link";
import type { ScanResult } from "@/lib/scan/analyze";
import { counted, verdictText } from "@/lib/scan/verdict";

const FORMAT_LABEL: Record<ScanResult["format"], string> = {
  packetcheck: "PacketCheck report",
  "windows-netstat": "Windows netstat",
  "macos-netstat": "macOS netstat",
  "linux-netstat": "Linux netstat",
  ss: "ss output",
  lsof: "lsof output",
  unknown: "unrecognised text",
};

const SEV_LABEL = { high: "High", medium: "Check", low: "Low", info: "Info" } as const;

// Shown instead of the real verdict while the example log is open, so nobody reads it as their own result.
const EXAMPLE = {
  title: "Example, not your computer",
  text: "This is what a log with signs of remote access looks like. Nothing here is about your computer. Close the example and paste your own log to check it.",
};

// Where verdictText's "We can't say all clear" turns from what to do to what the report does not show.
const MISSING_STARTS = "We found no remote access in the lines we could read";

export default function ScanResultView({ result, example = false }: { result: ScanResult; example?: boolean }) {
  const v = example ? EXAMPLE : verdictText(result);
  // "We can't say all clear": nothing was found, but the report does not show everything. Many people see this
  // answer, so it has a fixed order: what to do, the button that does it, then what the report does not show in a
  // block of its own. The words are verdictText's, unchanged; only where they stand is decided here. If the wording
  // ever changes so that the second part is not found, the text is shown as it comes.
  const cantSay = !example && result.verdict === "review" && !result.findings.some((f) => f.severity === "medium");
  const unread = !example && result.verdict === "empty" && result.gaps.includes("unreadable");
  const at = cantSay ? v.text.indexOf(MISSING_STARTS) : -1;
  const step = at > 0 ? v.text.slice(0, at).trim() : null;
  const scanner = (
    <Link href="/#scan" className="pc-btn pc-btn--ink pc-result__next">
      Get the free scanner
    </Link>
  );
  return (
    <div className="pc-result" aria-live="polite" data-example={example ? "" : undefined}>
      <div
        className={`pc-result__verdict pc-result__verdict--${example ? "empty" : unread ? "unread" : result.verdict}`}
        data-kind={cantSay ? "cant-say" : undefined}
      >
        <strong>{v.title}</strong>
        {step ? (
          <>
            <p className="pc-result__step">{step}</p>
            {scanner}
            <p className="pc-result__missing">{v.text.slice(at)}</p>
          </>
        ) : (
          <>
            {v.text.split("\n").map((part) => (
              <p key={part}>{part}</p>
            ))}
            {cantSay || unread ? scanner : null}
          </>
        )}
        {result.verdict !== "empty" ? (
          <p className="ui-muted">
            Read as {FORMAT_LABEL[result.format]}
            {result.os ? ` from ${result.os}` : ""} · {counted(result.listening, "open port")} ·{" "}
            {counted(result.connections, "live connection")} · {counted(result.publicRemotes.length, "internet address", "internet addresses")}
          </p>
        ) : null}
      </div>

      {result.findings.length > 0 ? (
        <ul className="pc-result__list">
          {result.findings.map((f, i) => (
            <li key={f.id}>
              <details className="pc-finding" open={i === 0 && f.severity === "high"}>
                <summary>
                  <span className={`ui-pill ui-pill--${f.severity}`}>
                    <span className="ui-dot" />
                    {SEV_LABEL[f.severity]}
                  </span>
                  <span className="pc-finding__title">{example ? "Example: " : ""}{f.title}</span>
                </summary>
                <div className="pc-finding__body">
                  <p>{f.detail}</p>
                  <p>
                    <b>What to do:</b> {f.action}
                  </p>
                  {f.evidence.map((e) => (
                    <code key={e}>{e}</code>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
