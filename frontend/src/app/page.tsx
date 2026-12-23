import type { Metadata } from "next";
import Link from "next/link";
import "./landing.css";
import ThumbBar from "@/components/landing/ThumbBar";
import ScanLauncher from "@/components/landing/ScanLauncher";
import PasteChecker from "@/components/landing/PasteChecker";
import ReadPanel from "@/components/landing/ReadPanel";
import PricingTable from "@/components/landing/PricingTable";
import Faq from "@/components/landing/Faq";
import Reveal from "@/components/landing/Reveal";
import { Footer, SiteHeader } from "@/components/landing/Chrome";
import { PRICE_TEXT } from "@/lib/payments";
import StructuredData from "@/components/landing/StructuredData";

// Title, description and preview come from the layout.
export const metadata: Metadata = { alternates: { canonical: "/" } };

const NOT_YOURS = "Example, not your computer";

export default function Home() {
  return (
    <div className="pc">
      <StructuredData />
      <SiteHeader />

      <main id="main">
        <section className="pc-wrap pc-hero" aria-labelledby="hero-title">
          <div className="pc-hero__copy">
            <h1 id="hero-title"><span>Is anyone else</span> <span>on your computer?</span></h1>
            <p className="pc-hero__lead">
              A 30-second, read-only scan for Remote Desktop, remote-control apps and backdoors that
              fishy software leaves behind, even after you deleted it. Free to run, and nothing is uploaded.
            </p>
            <div className="pc-hero__actions">
              <a href="#scan" className="pc-btn">Run the free scan</a>
              <a href="#check" className="pc-link">I already have logs</a>
            </div>
            <ul className="pc-hero__facts">
              <li>Windows, macOS, Linux</li>
              <li>Changes nothing</li>
              <li>{PRICE_TEXT.fact}</li>
            </ul>
          </div>

          {/* The same first steps, in the same order, as the guide it links to. */}
          <aside className="pc-aid" aria-labelledby="aid-title">
            <h2 id="aid-title">Just let a caller into your computer?</h2>
            <ol>
              <li><span><b>Disconnect it.</b> Turn off Wi-Fi or unplug the network cable.</span></li>
              <li><span><b>Call your bank.</b> Use the number on the back of your card, not a number the caller gave you.</span></li>
              <li><span><b>Change your passwords</b> from another device. Start with your email.</span></li>
            </ol>
            <Link href="/guides/someone-accessed-my-computer" className="pc-link">The first hour, step by step</Link>
          </aside>

          <div className="pc-hero__tool">
            <ScanLauncher />
          </div>
        </section>

        <section className="pc-wrap pc-section" aria-labelledby="how-title">
          <div className="pc-section__head">
            <h2 className="pc-h2" id="how-title">Three minutes, start to finish</h2>
            <p>For the moment after you installed something you shouldn&apos;t have, or let a &quot;support agent&quot; in.</p>
          </div>

          <ol className="pc-how">
            <li>
              <p>
                <b>To begin,</b> download the scanner for your system and run it. It reads your open
                ports, live connections, Remote Desktop settings, remote-control apps, startup entries and
                admin accounts. It changes nothing and sends nothing.
              </p>
              <figure className="pc-example">
                <figcaption>{NOT_YOURS}</figcaption>
                <pre data-ui className="pc-term" aria-label="Example scanner output, not your computer"><code>
<span className="t-ok">  PacketCheck quick scan</span>{"\n"}
<span className="t-dim">  Read-only. Nothing is changed or uploaded.</span>{"\n\n"}
<span className="t-dim">  [1/6] Network connections{"\n"}  [2/6] Remote Desktop and active sessions{"\n"}  [3/6] Remote-control services and programs{"\n"}  [4/6] Programs that start automatically{"\n"}  [5/6] Administrator accounts{"\n"}  [6/6] Antivirus status</span>{"\n\n"}
<span className="t-ok">  Done in 4.2 s. 14 open ports, 23 live connections.</span>{"\n"}
<span className="t-warn">  ! Remote Desktop is switched ON.</span>{"\n"}
<span className="t-warn">  ! Remote-control software found: AnyDesk</span>{"\n\n"}
<span className="t-dim">  Report saved to: Desktop\packetcheck-report.txt</span>
</code></pre>
              </figure>
            </li>

            <li>
              <p>
                <b>Thirty seconds later,</b> the report is on your clipboard and your Desktop. Paste it into
                the checker below and your browser sorts every connection into expected, worth a look, and
                red, with what to click for each one.
              </p>
              <figure className="pc-example">
                <figcaption>{NOT_YOURS}</figcaption>
                <Reveal>
                  <div data-ui className="pc-verdict">
                    <div className="ui-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                      <strong>23 connections sorted</strong>
                      <span className="ui-muted">in your browser</span>
                    </div>
                    <div className="pc-verdict__bar" aria-hidden>
                      <span style={{ flex: 19 }} />
                      <span style={{ flex: 3 }} />
                      <span style={{ flex: 1 }} />
                    </div>
                    <div className="ui-row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <span className="ui-pill ui-pill--ok"><span className="ui-dot" />19 expected</span>
                      <span className="ui-pill ui-pill--medium"><span className="ui-dot" />3 check</span>
                      <span className="ui-pill ui-pill--high"><span className="ui-dot" />1 high: port 4444</span>
                    </div>
                  </div>
                </Reveal>
              </figure>
            </li>

            <li>
              <p>
                <b>If something looks off,</b> ask for the AI second opinion. It looks up the first 12
                public IPv4 addresses in the report on AbuseIPDB and explains each finding in plain words: what it is,
                whether it is normal, and the exact steps to close it.
              </p>
              <figure className="pc-example">
                <figcaption>{NOT_YOURS}</figcaption>
                <div data-ui className="pc-verdict">
                  <span className="ui-pill ui-pill--high" style={{ width: "fit-content" }}><span className="ui-dot" />High</span>
                  <strong>svcupd.exe is talking to a known attack server</strong>
                  <span className="ui-muted">
                    45.137.21.9 has an abuse score of 100 and is reached on port 4444, a backdoor default. The
                    program runs from AppData\Local\Temp and starts with Windows.
                  </span>
                  <span>Unplug the network cable or turn off Wi-Fi, then run Microsoft Defender Offline.</span>
                </div>
              </figure>
            </li>
          </ol>

          <div className="pc-how__alt">
            <p>
              <b>Already have logs?</b> Skip the scanner. Paste the output of any of these straight in.
            </p>
            <div className="pc-chips">
              <code>netstat -ano</code>
              <code>netstat -anob</code>
              <code>ss -tunap</code>
              <code>lsof -i -n -P</code>
              <code>netstat -an</code>
            </div>
          </div>
        </section>

        <PasteChecker />
        <ReadPanel />
        <PricingTable />
        <Faq />

        <section className="pc-band" aria-labelledby="band-title">
          <div className="pc-wrap pc-band__in">
            <div>
              <h2 id="band-title">Check before you worry</h2>
              <p>
                A century ago, every call went through someone at a switchboard who could see who was
                connected to whom. Your computer has no one watching. Thirty seconds tells you whether that
                download left a line open.
              </p>
              <a href="#scan" className="pc-btn">Run the free scan</a>
            </div>
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/switchboard-1902.jpg"
                width={1126}
                height={719}
                loading="lazy"
                decoding="async"
                alt="Operators at a long telephone switchboard in 1902, plugging cords to connect calls."
              />
              <figcaption>A telephone exchange in 1902: every connection made by hand, in plain view.</figcaption>
            </figure>
          </div>
        </section>
      </main>

      <ThumbBar />
      <Footer />
    </div>
  );
}
