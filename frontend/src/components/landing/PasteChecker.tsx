"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import Link from "next/link";
import posthog from "posthog-js";
import { SignedIn, SignedOut, SignUpButton } from "@clerk/nextjs";
import { analyze, SAMPLE_WINDOWS_NETSTAT } from "@/lib/scan/analyze";
import ScanResultView from "@/components/scan/ScanResultView";

export const REPORT_KEY = "pc:pending-report";
// "ask=1" is what lets the app page run the AI check by itself: only this click puts it there.
const ASK_URL = "/app?tab=scan&ask=1";

function stash(text: string) {
  try {
    sessionStorage.setItem(REPORT_KEY, text);
  } catch {
    // Private mode: the user can paste again in the app.
  }
}

export default function PasteChecker() {
  // The example is never put into the visitor's own text: the box shows one or the other, so the
  // two cannot mix. Both change (and defer) together, so a result always keeps its right label.
  const [box, setBox] = useState({ own: "", example: false });
  const shown = useDeferredValue(box);
  const result = useMemo(() => analyze(shown.example ? SAMPLE_WINDOWS_NETSTAT : shown.own), [shown]);
  const input = useRef<HTMLTextAreaElement>(null);
  const setOwn = (own: string) => setBox({ own, example: false });
  const closeExample = () => {
    setBox((b) => ({ ...b, example: false }));
    input.current?.focus();
  };

  return (
    <section className="pc-wrap pc-section ph-no-capture" aria-labelledby="check-title">
      <div className="pc-section__head">
        <h2 className="pc-h2" id="check-title">Paste it in. <span aria-hidden>Read it out.</span></h2>
      </div>

      <div className="pc-check__bench" id="check">
        <div className="pc-check__in">
          <div className="pc-check__label">
            <label htmlFor="pc-input">
              {box.example ? "EXAMPLE LOG (not your computer): a Windows PC after a fake support call." : "Your report"}
            </label>
            <span>
              {box.example ? (
                <button type="button" onClick={closeExample}>Close the example</button>
              ) : (
                <>
                  <button type="button" onClick={() => setOwn("")}>Clear</button>
                  <button type="button" onClick={() => setBox((b) => ({ ...b, example: true }))}>
                    Example log (not your computer)
                  </button>
                </>
              )}
            </span>
          </div>
          <textarea
            id="pc-input"
            className="pc-paste"
            ref={input}
            value={box.example ? SAMPLE_WINDOWS_NETSTAT : box.own}
            readOnly={box.example}
            onChange={(e) => setOwn(e.target.value)}
            onPaste={(e) => {
              // Only the shape of the result is recorded, never the pasted text.
              const clip = e.clipboardData.getData("text");
              const pasted = analyze(clip);
              posthog.capture("paste_checked", { format: pasted.format, verdict: pasted.verdict, findings: pasted.findings.length });
              if (box.example && clip) {
                // Pasting over the example replaces it.
                e.preventDefault();
                setOwn(clip);
              }
            }}
            spellCheck={false}
            autoComplete="off"
            placeholder={"Paste your log here.\n(The scanner copies it for you. You can also paste netstat -ano, ss -tunap or lsof -i output.)"}
          />
        </div>

        <div className="pc-check__out">
          <ScanResultView result={result} example={shown.example} />
          <div className="pc-check__foot">
            <span className="pc-private">Checked in your browser. Nothing has been sent anywhere.</span>
            {box.example || shown.example ? (
              <button type="button" className="pc-btn" onClick={closeExample}>
                Close the example and paste my log
              </button>
            ) : result.verdict !== "empty" ? (
              <>
                <span className="ui-muted">The AI second opinion uses 1 check.</span>
                <SignedIn>
                  <Link href={ASK_URL} className="pc-btn" onClick={() => stash(box.own)}>
                    Get the AI second opinion
                  </Link>
                </SignedIn>
                <SignedOut>
                  <SignUpButton forceRedirectUrl={ASK_URL} signInForceRedirectUrl={ASK_URL}>
                    <button type="button" className="pc-btn" onClick={() => stash(box.own)}>
                      Get the AI second opinion
                    </button>
                  </SignUpButton>
                </SignedOut>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
