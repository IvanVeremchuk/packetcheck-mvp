"use client";

import { useState } from "react";

type Part = { id: string; name: string; note: string };

// In the order of the example report beside them.
const PARTS: Part[] = [
  { id: "ports", name: "Open ports", note: "Programs waiting for someone to connect: RDP 3389, VNC 5900, AnyDesk 7070, backdoor ports like 4444." },
  { id: "conns", name: "Live connections", note: "Every internet address the computer is talking to right now, and the program behind each one." },
  { id: "rdp", name: "Remote Desktop", note: "Whether RDP is on, whether its sign-in protection is off, and whether someone is in a session now." },
  { id: "tools", name: "Remote-control apps", note: "TeamViewer, AnyDesk, ScreenConnect, NetSupport, Remote Utilities and dozens more, even after you deleted the app." },
  { id: "start", name: "Startup and tasks", note: "Anything set to come back after a restart: Run keys, startup folder, scheduled tasks, launch agents." },
  { id: "admins", name: "Admins and antivirus", note: "Who has admin rights, whether Defender is off, and folders it has been told to ignore." },
];

export default function ReadPanel() {
  const [focus, setFocus] = useState<string | null>(null);
  const cls = (id: string) => `pc-panel__part${focus === id ? " is-focus" : ""}`;

  return (
    <section className="pc-wrap pc-section" aria-labelledby="reads-title">
      <div className="pc-section__head">
        <h2 className="pc-h2" id="reads-title">What the scan reads</h2>
        <p>Six places a remote connection shows itself. This is an example report (not your computer).</p>
      </div>

      <div className="pc-reads">
        <ul className="pc-reads__list">
          {PARTS.map((part) => (
            <li key={part.id}>
              {/* Pointing at a place, or reaching it with the keyboard, shows where it is in the report. */}
              <button
                type="button"
                className="pc-note"
                aria-pressed={focus === part.id}
                aria-describedby={`part-${part.id}`}
                onMouseEnter={() => setFocus(part.id)}
                onMouseLeave={() => setFocus(null)}
                onFocus={() => setFocus(part.id)}
                onBlur={() => setFocus(null)}
              >
                <strong>{part.name}</strong>
                <span>{part.note}</span>
              </button>
            </li>
          ))}
        </ul>

        <figure className="pc-example">
          <figcaption>Example, not your computer</figcaption>
          <div data-ui className="pc-panel" data-focus={focus ?? undefined}>
            <div className="pc-panel__top">packetcheck-report.txt</div>
            <div className={cls("ports")} id="part-ports">
              <h3>Open ports</h3>
              <ul>
                <li><code>0.0.0.0:3389</code><span className="ui-pill ui-pill--medium">svchost · RDP</span></li>
                <li><code>0.0.0.0:7070</code><span className="ui-pill ui-pill--medium">AnyDesk.exe</span></li>
                <li><code>0.0.0.0:135</code><span className="ui-pill ui-pill--ok">Windows</span></li>
              </ul>
            </div>
            <div className={cls("conns")} id="part-conns">
              <h3>Live connections</h3>
              <ul>
                <li><code>→ 45.137.21.9:4444</code><span className="ui-pill ui-pill--high">svcupd.exe</span></li>
                <li><code>→ 185.229.191.39:443</code><span className="ui-pill ui-pill--medium">AnyDesk relay</span></li>
                <li><code>→ 140.82.113.26:443</code><span className="ui-pill ui-pill--ok">chrome.exe</span></li>
              </ul>
            </div>
            <div className={cls("rdp")} id="part-rdp">
              <h3>Remote Desktop</h3>
              <ul>
                <li><span>Remote Desktop</span><span className="ui-pill ui-pill--medium">On</span></li>
                <li><span>Sign-in protection (NLA)</span><span className="ui-pill ui-pill--ok">On</span></li>
                <li><span>Active remote sessions</span><span className="ui-muted">None</span></li>
              </ul>
            </div>
            <div className={cls("tools")} id="part-tools">
              <h3>Remote-control apps</h3>
              <ul>
                <li><span>AnyDesk service</span><span className="ui-pill ui-pill--medium">Running · Auto</span></li>
                <li><span>TeamViewer</span><span className="ui-muted">Not found</span></li>
              </ul>
            </div>
            <div className={cls("start")} id="part-start">
              <h3>Startup and tasks</h3>
              <ul>
                <li><code>HKCU Run · svcupd</code><span className="ui-pill ui-pill--high">AppData\Temp</span></li>
                <li><code>OneDrive</code><span className="ui-pill ui-pill--ok">Microsoft</span></li>
              </ul>
            </div>
            <div className={cls("admins")} id="part-admins">
              <h3>Admins and antivirus</h3>
              <ul>
                <li><span>Admin accounts</span><span>Ann, support</span></li>
                <li><span>Defender real-time</span><span className="ui-pill ui-pill--ok">On</span></li>
                <li><span>Defender exclusions</span><span className="ui-muted">None</span></li>
              </ul>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
