import Link from "next/link";
import type { ScanResult } from "@/lib/scan/analyze";
import { verdictText } from "@/lib/scan/verdict";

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

export default function ScanResultView({ result, example = false }: { result: ScanResult; example?: boolean }) {
  const v = example ? EXAMPLE : verdictText(result);
  // The fourth kind of answer: nothing found, but the report does not show enough to say "all clear", or it could
  // not be read at all. It has its own calm look (not green, not amber, not red), with the next step as a button
  // before the reasons.
  const unsure =
    !example &&
    ((result.verdict === "review" && !result.findings.some((f) => f.severity === "medium")) ||
      (result.verdict === "empty" && result.gaps.includes("unreadable")));
  return (
    <div className="pc-result" aria-live="polite" data-example={example ? "" : undefined}>
      <div className={`pc-result__verdict pc-result__verdict--${example ? "empty" : unsure ? "unsure" : result.verdict}`}>
        <strong>{v.title}</strong>
        {unsure ? <Link href="/#scan" className="pc-btn pc-btn--ink pc-result__next">Get the free scanner</Link> : null}
        <p>{v.text}</p>
        {result.verdict !== "empty" ? (
          <p className="ui-muted">
            Read as {FORMAT_LABEL[result.format]}
            {result.os ? ` from ${result.os}` : ""} · {result.listening} open ports ·{" "}
            {result.connections} live connections · {result.publicRemotes.length} internet addresses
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
