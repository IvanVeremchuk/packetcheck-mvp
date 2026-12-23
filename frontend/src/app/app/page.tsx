"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import posthog from "posthog-js";
import "../landing.css";
import { analyze, condenseForAI, type Condensed } from "@/lib/scan/analyze";
import {
  addressSummary, CHARGE_RULE_HERE, cutSummary, IPV4_ONLY, lookupSummary, MAX_ADDRESSES, MAX_EXPLANATIONS, NO_ADDRESSES,
  type AddressCount, type Lookups,
} from "@/lib/checks";
import {
  backend, CheckError, CONNECTION_LOST, LeftPage, NO_ANSWER, START_NEW, TRY_AGAIN, WAITING_TEXT, type OpenChecks, type Waiting,
} from "@/lib/backend";
import { checksLeft, countAgain, type ChecksLeft } from "@/lib/credits";
import { reportCount, scoreMeaning } from "@/lib/scan/reputation";
import ScanResultView from "@/components/scan/ScanResultView";
import { NOT_FOR_SALE, PAYMENTS_OPEN } from "@/lib/payments";
import SubscribeButton from "@/components/SubscribeButton";
import { tabKeys } from "@/components/tabKeys";
import { Footer, SiteHeader } from "@/components/landing/Chrome";
import { REPORT_KEY } from "@/components/landing/PasteChecker";

type AnalysisResult = {
  ip: string;
  risk_score: number;
  reports?: number | null;
  country: string;
  ai_explanation?: string | null;
  error?: string;
};

type Opinion = {
  verdict: "clear" | "review" | "alert";
  headline: string;
  summary: string;
  items: Array<{ title: string; severity: "high" | "medium" | "low" | "ok"; explanation: string; action: string }>;
  next_steps: string[];
  ip_reputation: Array<{ ip: string; risk_score: number; reports?: number | null; country: string; owner: string }>;
  lookups?: Lookups;
  report_cut?: boolean;
  askedAt?: number; // only when the answer was asked for again
  usage?: { plan: string; monthly_left: number; credits: number };
};

// On a phone the button is often the last thing on the screen: bring the note under it into view.
const intoView = (note: HTMLElement | null) => note?.scrollIntoView({ block: "nearest" });

function WaitingNote({ waiting }: { waiting: "starting" | "late" }) {
  return <p ref={intoView} className="pc-app__partial pc-app__waiting" role="status">{WAITING_TEXT[waiting]}</p>;
}

type Failure = { message: string; button?: string };

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** What went wrong or, without that, that an answer is still open, for example after a reload. */
function ProblemNote({ failed, openAt }: { failed: Failure | null; openAt?: number }) {
  if (!failed && !openAt) return null;
  return (
    <p ref={intoView} className="pc-app__error" role="alert">
      {failed?.message ?? `The answer to your check from ${time(openAt!)} has not arrived here. Press Try again to ask for it: that never uses another check.`}
    </p>
  );
}

export default function AppPage() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const searchParams = useSearchParams();
  const checkoutStatus = searchParams?.get("checkout");
  const [tab, setTab] = useState<"scan" | "logs">(searchParams?.get("tab") === "logs" ? "logs" : "scan");

  const meta = (user?.publicMetadata ?? {}) as Record<string, unknown>;
  const plan = typeof meta.plan === "string" ? meta.plan : "free";
  const [usage, setUsage] = useState<ChecksLeft | null>(null);
  const { monthly_left: monthlyLeft, credits } = usage ?? checksLeft(meta);

  // The backend may be asleep: start it now, so it is ready when the visitor asks for a check.
  useEffect(() => {
    if (isSignedIn) backend.wake();
  }, [isSignedIn]);
  // Leaving the page stops a check that was not sent yet.
  const leaving = useRef<AbortController | null>(null);
  useEffect(() => {
    const page = new AbortController();
    leaving.current = page;
    return () => page.abort();
  }, []);
  // Set while a check waits for the backend to start.
  const [waiting, setWaiting] = useState<Waiting>(null);
  const freshToken = useCallback(() => getToken({ skipCache: true }), [getToken]);
  // After a lost connection the check may still be charged: keep the "checks left" line right.
  const [counting, setCounting] = useState(false);
  const countRound = useRef(0);
  const stopCounting = useCallback(() => {
    countRound.current += 1;
    setCounting(false);
  }, []);
  useEffect(() => stopCounting, [stopCounting]);
  // Checks without an answer. As long as there is one, the button only asks for that answer.
  const [open, setOpen] = useState<OpenChecks>({});
  // In a browser that forgets open checks on a reload, the button always says that it uses a check.
  const [forgets, setForgets] = useState(false);
  const showProblem = useCallback((error: unknown, show: (failed: Failure) => void) => {
    const failed = error instanceof CheckError ? error : new Error("Unexpected error");
    show(failed);
    if (!user || leaving.current?.signal.aborted || ![CONNECTION_LOST, NO_ANSWER].includes(failed.message)) return;
    const round = ++countRound.current;
    const stopped = () => countRound.current !== round;
    setCounting(true);
    const read = async () => (await user.reload()).publicMetadata as Record<string, unknown>;
    void countAgain(read, setUsage, { monthly_left: monthlyLeft, credits }, stopped).then(() => {
      if (!stopped()) setCounting(false);
    });
  }, [user, monthlyLeft, credits]);

  // ---- remote-access scan
  const [report, setReport] = useState("");
  const local = useMemo(() => analyze(report), [report]);
  const [opinion, setOpinion] = useState<Opinion | null>(null);
  // What was sent for the opinion on screen; the text in the box can change afterwards. Unknown after a reload.
  const [sent, setSent] = useState<Condensed | null>(null);
  const [asking, setAsking] = useState(false);
  const [scanError, setScanError] = useState<Failure | null>(null);

  // Guards against a second request: a double click, a re-render or React Strict Mode.
  const inFlight = useRef(false);
  const [autoAsk, setAutoAsk] = useState(false);

  useEffect(() => {
    // "ask=1" comes only from a fresh click on the home page. Take it out of the address at once,
    // so a reload or a later visit never starts a check.
    const url = new URL(window.location.href);
    const ask = url.searchParams.get("ask") === "1";
    setOpen(backend.openChecks());
    setForgets(!backend.remembers());
    if (ask) {
      url.searchParams.delete("ask");
      window.history.replaceState(null, "", url);
    }
    try {
      const pending = sessionStorage.getItem(REPORT_KEY);
      if (pending) {
        // One-time handoff from the landing page; sessionStorage only exists after hydration.
        setReport(pending);
        sessionStorage.removeItem(REPORT_KEY);
        if (ask && !backend.openChecks()["/scan"]) setAutoAsk(true);
      }
    } catch {
      // storage unavailable
    }
  }, []);

  const askAI = useCallback(async () => {
    if (inFlight.current) return;
    if (!isSignedIn) {
      setScanError({ message: "Sign in first. Your report has not been sent." });
      return;
    }
    inFlight.current = true;
    setAsking(true);
    setScanError(null);
    setOpinion(null);
    stopCounting();
    try {
      posthog.capture("scan_ai_started", { local_verdict: local.verdict, findings: local.findings.length });
      const condensed = condenseForAI(report);
      if (!backend.openChecks()["/scan"]) setSent(condensed);
      const answer = await backend.check("/scan", {
        report_text: condensed.text,
        report_cut: condensed.cut,
        local_verdict: local.verdict,
        local_findings: local.findings.map((f) => ({
          severity: f.severity,
          title: f.title,
          detail: f.detail,
          evidence: f.evidence,
        })),
      }, freshToken, setWaiting, leaving.current?.signal);
      const data = answer.data as Opinion;
      setOpinion({ ...data, askedAt: answer.askedAt });
      if (data.usage) setUsage(data.usage);
      posthog.capture("scan_ai_completed", { verdict: data.verdict });
    } catch (error) {
      if (error instanceof LeftPage) return;
      showProblem(error, setScanError);
      posthog.capture("scan_ai_failed", { message: String(error) });
    } finally {
      setOpen(backend.openChecks());
      inFlight.current = false;
      setAsking(false);
    }
  }, [freshToken, isSignedIn, local, report, showProblem, stopCounting]);

  // Arrived from the home page's "Get the AI second opinion" button: that click already
  // asked for it, so run it once here instead of showing the same button again. Decided once, on
  // arrival: signing in or getting credits later does not start it.
  useEffect(() => {
    if (!autoAsk || !isLoaded) return;
    setAutoAsk(false);
    if (!isSignedIn || local.verdict === "empty" || (monthlyLeft <= 0 && credits <= 0)) return;
    void askAI();
  }, [autoAsk, isLoaded, isSignedIn, local.verdict, monthlyLeft, credits, askAI]);

  // ---- IP log analysis (existing feature)
  const [logText, setLogText] = useState("");
  const [results, setResults] = useState<AnalysisResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [logError, setLogError] = useState<Failure | null>(null);
  const [logNotice, setLogNotice] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<AddressCount | null>(null);

  const readFile = async (event: React.ChangeEvent<HTMLInputElement>, set: (t: string) => void) => {
    const file = event.target.files?.[0];
    if (file) set(await file.text());
  };

  const handleAnalyze = async () => {
    // The page can outlive the sign-in (another tab, an ended session): never send a log then.
    if (!isSignedIn) return;
    if (!logText.trim() && !open["/analyze"]) {
      setLogError({ message: "Paste log text or upload a .txt file first." });
      return;
    }
    setLoading(true);
    setLogError(null);
    setLogNotice(null);
    setAddresses(null);
    stopCounting();
    setResults([]);
    try {
      posthog.capture("analysis_started");
      const answer = await backend.check("/analyze", { log_text: logText }, freshToken, setWaiting, leaving.current?.signal);
      const data = answer.data as AnalysisResult[];
      // Sent only when a check was charged, so the "checks left" line is right without a reload.
      const left = answer.headers.get("X-Usage");
      if (left) setUsage(JSON.parse(left));
      const count = answer.headers.get("X-Addresses");
      if (count) setAddresses(JSON.parse(count));
      setResults(data);
      if (answer.askedAt) setLogNotice(`This is the answer to your check from ${time(answer.askedAt)}.`);
      else if (data.length === 0) setLogNotice(NO_ADDRESSES);
      else if (data.every((row) => row.error)) setLogNotice("None of the lookups worked. No check was used. Try again later.");
      posthog.capture("analysis_completed", { result_count: data.length });
    } catch (error) {
      if (error instanceof LeftPage) return;
      showProblem(error, setLogError);
      posthog.capture("analysis_failed", { message: String(error) });
    } finally {
      setOpen(backend.openChecks());
      setLoading(false);
    }
  };

  const reportCut = Boolean(opinion?.report_cut ?? sent?.cut);
  const lookups = opinion?.lookups ? lookupSummary(opinion.lookups, reportCut) : null;
  const buyMore = monthlyLeft > 0 || credits > 0 ? null : PAYMENTS_OPEN ? (
    <SubscribeButton kind="pack" label="Buy 10 checks for $3" className="pc-btn" />
  ) : (
    <p className="pc-app__partial" style={{ margin: 0 }}>{NOT_FOR_SALE}</p>
  );

  const costHint = buyMore && !PAYMENTS_OPEN ? "" : CHARGE_RULE_HERE;

  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const openBillingPortal = async () => {
    setPortalBusy(true);
    setPortalError(null);
    try {
      const response = await fetch("/api/billing-portal", { method: "POST" });
      if (response.status === 404) return setPortalError("There is no Stripe subscription for this account, so there is nothing to manage.");
      if (!response.ok) throw new Error();
      window.location.href = ((await response.json()) as { url: string }).url;
    } catch {
      setPortalError("Billing did not open. Please try again later.");
    } finally {
      setPortalBusy(false);
    }
  };

  return (
    <div className="pc pc-app">
      <SiteHeader current="app" />

      <main id="main" className="pc-wrap pc-app__main">
        <div className="pc-app__head">
          <div>
            <h1 className="pc-h2">Your checks</h1>
            <p className="pc-app__usage">
              {plan === "pro" ? "Pro" : "Free"} plan · {monthlyLeft} AI check{monthlyLeft === 1 ? "" : "s"} left this month
              {credits > 0 ? ` · ${credits} pack credit${credits === 1 ? "" : "s"}` : ""}
              {counting ? " · looking if the lost check was counted…" : ""}
              {plan === "pro" ? (
                <>
                  <span className="pc-app__sep">{" · "}</span>
                  <button type="button" className="pc-link pc-app__billing" onClick={openBillingPortal} disabled={portalBusy}>
                    {portalBusy ? "Opening…" : "Manage billing"}
                  </button>
                </>
              ) : null}
            </p>
            {portalError ? <p className="pc-app__error" role="alert">{portalError}</p> : null}
          </div>
          <div className="ui-tabs pc-app__tabs" data-ui role="tablist" aria-label="Check type" onKeyDown={tabKeys}>
            <button role="tab" type="button" className="ui-tab" aria-selected={tab === "scan"} tabIndex={tab === "scan" ? 0 : -1} onClick={() => setTab("scan")}>
              Remote-access scan
            </button>
            <button role="tab" type="button" className="ui-tab" aria-selected={tab === "logs"} tabIndex={tab === "logs" ? 0 : -1} onClick={() => setTab("logs")}>
              Server log IPs
            </button>
          </div>
        </div>

        {checkoutStatus === "pack" || checkoutStatus === "pro" || checkoutStatus === "success" ? (
          <p className="pc-app__notice">
            {checkoutStatus === "pack"
              ? "Payment received. Your 10 checks appear within a few seconds; refresh if they don't."
              : "Payment received. Pro is active."}
          </p>
        ) : null}

        {tab === "scan" ? (
          <div className="pc-app__grid ph-no-capture" key="scan" data-tab="scan">
            <section className="pc-app__in" aria-labelledby="report-label">
              <div className="pc-app__label">
                <label id="report-label" htmlFor="report">Your report</label>
                <label className="pc-link pc-app__file">
                  Open file
                  <input type="file" accept=".txt,.log" onChange={(e) => readFile(e, setReport)} />
                </label>
              </div>
              <textarea
                id="report"
                value={report}
                onChange={(e) => {
                  setReport(e.target.value);
                  setOpinion(null);
                }}
                spellCheck={false}
                placeholder={"Paste packetcheck-report.txt here.\nNo report yet? Download the scanner from the home page."}
              />
              <div className="pc-app__actions">
                {buyMore && !open["/scan"] ? buyMore : (
                  <button type="button" className={opinion ? "pc-btn pc-btn--quiet" : "pc-btn"} onClick={askAI} disabled={asking || (local.verdict === "empty" && !open["/scan"])}>
                    {asking ? (waiting ? "Starting the checker…" : "Asking the AI…") : open["/scan"] ? TRY_AGAIN : scanError?.button ?? (forgets ? START_NEW : "Get the AI second opinion")}
                  </button>
                )}
                {asking && waiting ? <WaitingNote waiting={waiting} /> : null}
                {asking ? null : <ProblemNote failed={scanError} openAt={open["/scan"]?.at} />}
                {open["/scan"] || !costHint ? null : <span className="pc-app__hint">{costHint}</span>}
              </div>
            </section>

            <section className="pc-app__out" aria-label="Results">
              {opinion ? (
                <div data-ui className="pc-opinion">
                  <div className={`pc-result__verdict pc-result__verdict--${opinion.verdict}`}>
                    <strong>{opinion.headline || "AI second opinion"}</strong>
                    <p>{opinion.summary}</p>
                  </div>
                  {opinion.askedAt ? <p className="pc-app__hint">This is the answer to your check from {time(opinion.askedAt)}.</p> : null}
                  {/* What to do comes right after the verdict; the details follow. */}
                  {opinion.next_steps.length > 0 ? (
                    <div className="pc-opinion__steps">
                      <strong>Next steps</strong>
                      <ol>{opinion.next_steps.map((s) => <li key={s}>{s}</li>)}</ol>
                    </div>
                  ) : null}
                  {reportCut ? (
                    <p className="pc-app__partial" style={{ margin: 0 }}>{cutSummary(sent ?? { readLines: 0, totalLines: 0 })}</p>
                  ) : null}
                  {lookups ? (
                    <p className={lookups.complete ? "pc-app__hint" : "pc-app__partial"} style={{ margin: 0 }}>{lookups.text}</p>
                  ) : null}
                  <ul className="pc-result__list" style={{ maxHeight: "none" }}>
                    {opinion.items.map((item) => (
                      <li key={item.title} className="pc-finding" style={{ padding: "12px 14px" }}>
                        <div className="ui-row" style={{ alignItems: "start" }}>
                          <span className={`ui-pill ui-pill--${item.severity === "ok" ? "ok" : item.severity}`}>
                            <span className="ui-dot" />
                            {item.severity === "ok" ? "Normal" : item.severity === "high" ? "High" : item.severity === "medium" ? "Check" : "Low"}
                          </span>
                          <span className="pc-finding__title">{item.title}</span>
                        </div>
                        <p style={{ marginTop: 8 }}>{item.explanation}</p>
                        {item.action ? <p style={{ marginTop: 6 }}><b>What to do:</b> {item.action}</p> : null}
                      </li>
                    ))}
                  </ul>
                  {opinion.ip_reputation.length > 0 ? (
                    <table className="pc-ip">
                      <caption>Internet addresses checked on AbuseIPDB (IPv4 only, at most {MAX_ADDRESSES} per report)</caption>
                      <thead><tr><th>Address</th><th>Abuse score</th><th>Country</th><th>Owner</th></tr></thead>
                      <tbody>
                        {opinion.ip_reputation.map((r) => (
                          <tr key={r.ip}>
                            <td><code>{r.ip}</code></td>
                            <td className={r.risk_score >= 50 ? "is-bad" : undefined}>
                              {r.risk_score}
                              {reportCount(r.reports) ? ` (${reportCount(r.reports)})` : ""}
                            </td>
                            <td>{r.country || "?"}</td>
                            <td>{r.owner || "unknown"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                  {local.verdict === "empty" ? null : (
                    <details className="pc-opinion__local">
                      <summary>Show the free rule check ({local.findings.length} findings)</summary>
                      <ScanResultView result={local} />
                    </details>
                  )}
                </div>
              ) : (
                <div data-ui style={{ border: 0, background: "transparent" }}>
                  <ScanResultView result={local} />
                  {local.verdict === "empty" && !report.trim() ? <Link href="/#scan" className="pc-link pc-app__more">No report yet? Get the free scanner</Link> : null}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="pc-app__grid ph-no-capture" key="logs" data-tab="logs">
            <section className="pc-app__in" aria-labelledby="logs-label">
              <div className="pc-app__label">
                <label id="logs-label" htmlFor="logs">SSH, firewall or web server log</label>
                <label className="pc-link pc-app__file">
                  Open file
                  <input type="file" accept=".txt,.log" onChange={(e) => readFile(e, setLogText)} />
                </label>
              </div>
              <textarea
                id="logs"
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                spellCheck={false}
                placeholder="Paste your server log here."
              />
              <div className="pc-app__actions">
                {isLoaded && !isSignedIn ? (
                  <Link href={`/sign-in?redirect_url=${encodeURIComponent("/app?tab=logs")}`} className="pc-btn">
                    Sign in to check this log
                  </Link>
                ) : buyMore && !open["/analyze"] ? buyMore : (
                  <button type="button" className="pc-btn" onClick={handleAnalyze} disabled={loading || !isSignedIn}>
                    {loading ? (waiting ? "Starting the checker…" : "Checking addresses…") : open["/analyze"] ? TRY_AGAIN : logError?.button ?? (forgets ? START_NEW : "Check the IPs in this log")}
                  </button>
                )}
                {loading && waiting ? <WaitingNote waiting={waiting} /> : null}
                {loading ? null : <ProblemNote failed={logError} openAt={open["/analyze"]?.at} />}
                <span className="pc-app__hint">
                  {isLoaded && !isSignedIn
                    ? "You are signed out, so this log cannot be sent. Copy it first: the page clears when you sign in."
                    : `The first ${MAX_ADDRESSES} public IPv4 addresses in the log are looked up on AbuseIPDB. IPv6 addresses are not checked. ${open["/analyze"] ? "" : costHint}`}
                </span>
              </div>
            </section>
            <section className="pc-app__out" aria-label="Results">
              {logNotice ? <p className="pc-app__partial" role="status">{logNotice}</p> : null}
              {results.length > 0 && addresses ? (
                <p className={addresses.found > addresses.checked ? "pc-app__partial" : "pc-app__hint"} role="status">
                  {addressSummary(addresses)} {IPV4_ONLY}
                </p>
              ) : null}
              {results.length === 0 ? (
                <p className="pc-app__hint">The {MAX_EXPLANATIONS} highest abuse scores over 50 get an AI explanation.</p>
              ) : (
                <table className="pc-ip" data-ui>
                  <thead><tr><th>Address</th><th>Country</th><th>Abuse score</th><th>What it means</th></tr></thead>
                  <tbody>
                    {results.map((item) => (
                      <tr key={item.ip}>
                        <td><code>{item.ip}</code></td>
                        <td>{item.country}</td>
                        <td className={item.risk_score >= 50 ? "is-bad" : undefined}>{item.error ? "?" : item.risk_score}</td>
                        <td style={{ whiteSpace: "pre-wrap" }}>
                          {item.error || [scoreMeaning(item.risk_score, item.reports), item.ai_explanation].filter(Boolean).join("\n\n")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
