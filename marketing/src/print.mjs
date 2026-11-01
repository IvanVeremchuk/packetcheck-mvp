// Printable pieces, US Letter: a fridge card (four to a page), two flyers, a repair-shop counter
// sign and a press fact sheet. Each is saved as a PDF to print and a PNG to preview.
//   node marketing/src/print.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open } from "./render.mjs";
import { mark } from "./cards.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "..", "print");

// QR codes are drawn by qrencode as SVG, so they stay sharp at any print size.
const qr = (url, px) =>
  execFileSync("qrencode", ["-t", "SVG", "-m", "0", "-o", "-", url])
    .toString()
    .replace(/^[\s\S]*?<svg[^>]*>/, `<svg viewBox="0 0 ${qrSize(url)} ${qrSize(url)}" width="${px}" height="${px}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">`)
    .replace(/#ffffff/g, "transparent")
    .replace(/#000000/g, "#2a2a26");
const qrSize = (url) => Number(execFileSync("qrencode", ["-t", "SVG", "-m", "0", "-o", "-", url]).toString().match(/viewBox="0 0 (\d+)/)[1]);

const PAGE = `<style>
@page { size: 8.5in 11in; margin: 0; }
.blank { display: inline-block; border-bottom: 2px solid currentColor; min-width: 6em; }
</style>`;

const fridge = () => `
<div style="padding:30px 28px 26px;height:100%;display:flex;flex-direction:column;background:var(--bg)">
  <span style="font-size:14px;font-weight:500;color:var(--accent)">Keep by the computer</span>
  <h1 style="font-size:31px;margin-top:10px;line-height:1.04">If anyone calls about your computer or your money:</h1>
  <p style="font-size:38px;font-weight:500;letter-spacing:-0.03em;margin-top:14px;color:var(--field)">Hang up, and call</p>
  <div style="margin-top:14px;font-size:16px;display:grid;gap:14px">
    <div>Name <span class="blank" style="min-width:250px"></span></div>
    <div>Number <span class="blank" style="min-width:232px"></span></div>
  </div>
  <ul style="list-style:none;margin-top:16px;font-size:13px;line-height:1.35;display:grid;gap:5px">
    <li>Microsoft, Apple, Amazon and your bank never call to fix your computer.</li>
    <li>Never install an app, read out a code or buy gift cards for a caller.</li>
    <li>A pop-up with a phone number is a scam. Ctrl + Shift + Esc → End task.</li>
  </ul>
  <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;gap:16px">
    <div style="font-size:12px;line-height:1.35;color:var(--muted)">Already let someone in?<br><b style="font-weight:500;color:var(--ink)">packetcheck.net/guides</b><br>Free. Nobody from PacketCheck will ever call you.</div>
    ${qr("https://packetcheck.net/guides/someone-accessed-my-computer?utm_source=fridge", 64)}
  </div>
</div>`;

const PIECES = [
  {
    name: "fridge-card",
    html: () => `${PAGE}
<div style="width:816px;height:1056px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;background:#fff">
  ${[0, 1, 2, 3].map((i) => `<div style="border-right:${i % 2 ? 0 : 1}px dashed #b9b3a3;border-bottom:${i < 2 ? 1 : 0}px dashed #b9b3a3;overflow:hidden">${fridge()}</div>`).join("")}
</div>`,
  },
  {
    name: "flyer-library-letter",
    html: () => `${PAGE}
<div class="card card--field" style="flex-direction:column;padding:64px 60px">
  <span style="font-size:20px;font-weight:500;opacity:0.85">Free class · 30 minutes · no computer needed</span>
  <h1 style="font-size:92px;margin-top:40px">Hang up, and check.</h1>
  <p class="lead" style="font-size:28px;margin-top:24px;max-width:620px">Staying safe from “computer support” scam calls and pop-ups, and what to do if someone already got in.</p>
  <ul style="list-style:none;margin-top:40px;font-size:21px;line-height:1.4;display:grid;gap:10px;max-width:640px">
    <li>The five lines scam callers use, and what’s true</li>
    <li>How to close a scam pop-up in ten seconds</li>
    <li>The first hour after letting someone in</li>
    <li>A card to keep by the computer, for you or a parent</li>
  </ul>
  <div class="ui" style="margin-top:44px;padding:28px 32px;font-size:22px;display:grid;gap:18px;color:var(--ink)">
    <div>When <span class="blank" style="min-width:520px"></span></div>
    <div>Where <span class="blank" style="min-width:510px"></span></div>
  </div>
  <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end">
    <div style="font-size:16px;line-height:1.4;opacity:0.9">${mark(20, true)}<br><br>Guides and a free, read-only check: packetcheck.net<br>Nobody from PacketCheck will ever call you.</div>
    <div style="background:#efeeea;padding:12px;border-radius:8px">${qr("https://packetcheck.net/guides?utm_source=library_flyer", 104)}</div>
  </div>
</div>`,
  },
  {
    name: "flyer-noticeboard-letter",
    html: () => `${PAGE}
<div class="card" style="flex-direction:column;padding:64px 60px">
  <span style="font-size:20px;font-weight:500;color:var(--accent)">After a “support” call</span>
  <h1 style="font-size:96px;margin-top:40px">Is anyone else on your computer?</h1>
  <p class="lead" style="font-size:28px;margin-top:28px;max-width:640px">A free check for remote-control apps, Remote Desktop and anything left behind. It takes 30 seconds, changes nothing, and uploads nothing.</p>
  <div style="margin-top:auto;display:grid;grid-template-columns:1fr auto;gap:36px;align-items:end">
    <div>
      <p style="font-size:44px;font-weight:500;letter-spacing:-0.03em">packetcheck.net</p>
      <p style="font-size:18px;margin-top:14px;line-height:1.45;color:var(--muted)">Free guides for the first hour: your bank, your passwords, removing the app.<br>Nobody from PacketCheck will ever call you.</p>
    </div>
    ${qr("https://packetcheck.net/?utm_source=noticeboard", 150)}
  </div>
  <div style="margin-top:40px;display:grid;grid-template-columns:repeat(6,1fr);border-top:1px dashed #b9b3a3">
    ${Array.from({ length: 6 }, (_, i) => `<div style="height:150px;border-left:${i ? 1 : 0}px dashed #b9b3a3;display:flex;align-items:center;justify-content:center"><span style="transform:rotate(-90deg);white-space:nowrap;font-size:15px;font-weight:500">packetcheck.net</span></div>`).join("")}
  </div>
</div>`,
  },
  {
    name: "counter-sign-shop-letter",
    html: () => `${PAGE}
<div class="card card--deep" style="flex-direction:column;padding:64px 60px">
  <span style="font-size:20px;font-weight:500;color:#a9c48a">At this counter</span>
  <h1 style="font-size:88px;margin-top:40px">Had a fake “Microsoft” or “refund” call?</h1>
  <p class="lead" style="font-size:30px;margin-top:28px;max-width:640px;color:var(--on-deep-muted)">Ask us for a remote-access check. We’ll look for remote-control apps, Remote Desktop and anything set to start on its own, and give you a plain-English report.</p>
  <div style="margin-top:auto;padding:30px 34px;border-radius:10px;background:#efeeea;color:var(--ink);font-size:24px">
    <span class="blank" style="min-width:640px;height:1.4em"></span>
    <p style="font-size:15px;color:var(--muted);margin-top:10px">Shop name</p>
  </div>
  <p style="font-size:15px;margin-top:22px;color:var(--on-deep-muted)">Check by PacketCheck · packetcheck.net · We will never call you about your computer, and neither will Microsoft.</p>
</div>`,
  },
  {
    name: "press-fact-sheet",
    html: () => `${PAGE}
<div class="card" style="flex-direction:column;padding:52px 60px 44px;font-size:14.5px;line-height:1.45">
  <div style="display:flex;justify-content:space-between;align-items:center">${mark(22)}<span style="font-size:14px;color:var(--muted)">Fact sheet · October 2026</span></div>
  <h1 style="font-size:44px;margin-top:30px">A free, read-only check for remote access after a scam call.</h1>
  <p class="lead" style="font-size:20px;margin-top:18px;max-width:640px">PacketCheck answers one question for people who just let a “support” caller into their computer: is anyone still connected?</p>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px 40px;margin-top:30px;margin-bottom:28px">
    <div><b style="font-weight:500">What it does</b><p style="margin-top:6px">A script for Windows, macOS and Linux lists live connections, Remote Desktop, remote-control apps, startup items, admin accounts and antivirus status in about 30 seconds. A free checker explains the report in the browser.</p></div>
    <div><b style="font-weight:500">What it doesn’t do</b><p style="margin-top:6px">It changes nothing, removes nothing and uploads nothing unless the user asks for an AI explanation. A clean result means nothing was found in that snapshot, not that a computer is safe.</p></div>
    <div><b style="font-weight:500">Why it’s trustworthy</b><p style="margin-top:6px">The scanner is a plain text file users can read before running it. All code is public on GitHub. Nobody from PacketCheck ever phones users or asks to connect to their computer.</p></div>
    <div><b style="font-weight:500">Price</b><p style="margin-top:6px">The scan, checker and guides are free. AI explanations: 3 a month free, then $3 for 10, or $5 a month for 150.</p></div>
    <div><b style="font-weight:500">Guides</b><p style="margin-top:6px">Eleven plain-language guides, including the first hour after a scam, helping a parent, the refund scam, and removing AnyDesk, TeamViewer, UltraViewer and ScreenConnect.</p></div>
    <div><b style="font-weight:500">The problem</b><p style="margin-top:6px">The FBI reported tech support fraud as the most reported scheme against older Americans in 2023, with over 17,600 complaints and more than $589 million in losses.</p></div>
  </div>
  <div class="ui" style="margin-top:auto;padding:22px 26px;display:grid;grid-template-columns:1fr 1fr;gap:12px 40px;font-size:15px">
    <div><b style="font-weight:500">Website</b> packetcheck.net</div>
    <div><b style="font-weight:500">Code</b> github.com/IvanVeremchuk/packetcheck-mvp</div>
    <div><b style="font-weight:500">Contact</b> [name, email]</div>
    <div><b style="font-weight:500">Images</b> packetcheck.net/press [to publish]</div>
  </div>
  <p style="font-size:12px;color:var(--muted);margin-top:14px">Source: FBI Philadelphia field office, “FBI Philadelphia warns elder fraud continues to be a growing problem”.</p>
</div>`,
  },
];

const b = await launch();
try {
  mkdirSync(OUT, { recursive: true });
  for (const p of PIECES) {
    const card = { name: `print-${p.name}`, w: 816, h: 1056, html: p.html };
    const check = await open(b, card, 2);
    const { data } = await b.page("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(OUT, `${p.name}.png`), Buffer.from(data, "base64"));
    const pdf = await b.page("Page.printToPDF", { preferCSSPageSize: true, printBackground: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
    writeFileSync(join(OUT, `${p.name}.pdf`), Buffer.from(pdf.data, "base64"));
    console.log(`${p.name}${check.bad.length ? " OVERFLOW " + check.bad.join(" | ") : ""}`);
  }
} finally {
  await b.close();
}
