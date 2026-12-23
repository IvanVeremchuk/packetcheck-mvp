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

export default function ScanResultView({ result, example = false }: { result: ScanResult; example?: boolean }) {
  const v = example ? EXAMPLE : verdictText(result);
  return (
    <div className="pc-result" aria-live="polite">
      <div className={`pc-result__verdict pc-result__verdict--${example ? "empty" : result.verdict}`}>
        <strong>{v.title}</strong>
        {v.text.split("\n").map((part) => <p key={part}>{part}</p>)}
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
