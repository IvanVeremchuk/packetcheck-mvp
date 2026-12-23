"use client";

import { useState, useSyncExternalStore } from "react";
import posthog from "posthog-js";
import { SCANNERS, type OS } from "@/lib/scan/scanners";
import Breakable from "./Breakable";
import { tabKeys } from "../tabKeys";

export function detectOS(): OS {
  if (typeof navigator === "undefined") return "windows";
  const ua = `${navigator.userAgent} ${(navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? ""}`;
  if (/Mac|iPhone|iPad/i.test(ua)) return "mac";
  if (/Linux|X11|CrOS/i.test(ua) && !/Android/i.test(ua)) return "linux";
  return "windows";
}

export function CopyButton({ text, onCopied }: { text: string; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          onCopied?.();
          setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
      aria-label={copied ? "Copied" : "Copy command"}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

const noSubscribe = () => () => {};

// The scripts are for computers. A phone cannot run them, so it gets one plain sentence instead of a dead end.
const onPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// Reads the visitor's own connection to this page (client only; null while rendering on the server).
function readSelf(): string {
  const secure = window.location.protocol === "https:";
  return `${window.location.hostname}|${window.location.port || (secure ? "443" : "80")}|${secure ? 1 : 0}`;
}

export default function ScanLauncher() {
  const detectedOS = useSyncExternalStore(noSubscribe, detectOS, () => null);
  const selfRaw = useSyncExternalStore(noSubscribe, readSelf, () => null);
  const phone = useSyncExternalStore(noSubscribe, onPhone, () => false);
  const [picked, setPicked] = useState<OS | null>(null);
  // A phone tells us nothing about the computer that is to be checked, so there we do not guess its system.
  const os: OS = picked ?? (phone ? null : detectedOS) ?? "windows";
  const detected = detectedOS !== null;
  const self = selfRaw
    ? { host: selfRaw.split("|")[0], port: selfRaw.split("|")[1], secure: selfRaw.split("|")[2] === "1" }
    : null;

  const s = SCANNERS[os];

  return (
    <div data-ui className="pc-launcher" id="scan">
      <div className="pc-launcher__head">
        <strong>Quick scan</strong>
        <span className="ui-muted">{phone ? "Pick your computer's system" : detected ? `${s.label} detected` : "Read-only · about 30 s"}</span>
      </div>

      <div className="ui-tabs" role="tablist" aria-label="Your system" onKeyDown={tabKeys}>
        {(Object.keys(SCANNERS) as OS[]).map((key) => (
          <button
            key={key}
            role="tab"
            type="button"
            className="ui-tab"
            aria-selected={os === key}
            tabIndex={os === key ? 0 : -1}
            onClick={() => setPicked(key)}
          >
            {SCANNERS[key].label}
          </button>
        ))}
      </div>

      {phone ? (
        <p className="pc-launcher__phone">
          <span>The scan runs on the computer you want to check, not on this phone. Open packetcheck.net on that computer.</span>
          <a href="mailto:?subject=PacketCheck&body=https%3A%2F%2Fpacketcheck.net%2F">Email the address to myself</a>
        </p>
      ) : null}

      <ol className="pc-launcher__steps" key={os}>
        <li>
          <span className="ui-muted">1. Download the scanner. It is plain text you can read first.</span>
          <a
            className="pc-launcher__dl"
            href={`/scan/${s.file}`}
            download
            onClick={() => posthog.capture("scanner_downloaded", { os })}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 2v9m0 0 3.5-3.5M8 11 4.5 7.5M3 14h10" /></svg>
            {s.file}
          </a>
        </li>
        <li>
          <span className="ui-muted">2. {s.where}</span>
          <div className="ui-cmd">
            <code><Breakable text={s.run} /></code>
            <CopyButton text={s.run} onCopied={() => posthog.capture("command_copied", { os })} />
          </div>
        </li>
        <li>
          <span className="ui-muted">3. Paste the report it copies for you into the checker below.</span>
        </li>
      </ol>

      <div className="pc-launcher__self" aria-live="polite">
        <span className="ui-muted">One connection we can already see: yours, to this page</span>
        <div className="pc-launcher__conn">
          <code>
            your browser → {self ? `${self.host}:${self.port}` : "this site"}
          </code>
          <span className={`ui-pill ${self?.secure === false ? "ui-pill--medium" : "ui-pill--ok"}`}>
            <span className="ui-dot" />
            {self?.secure === false ? "Not encrypted" : "Expected"}
          </span>
          <span className="ui-muted">
            {self?.secure === false
              ? "Plain HTTP on this address: fine for local testing only."
              : "Encrypted HTTPS, started by you. The scan sorts every other connection the same way."}
          </span>
        </div>
      </div>
    </div>
  );
}
