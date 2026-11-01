// Third batch: an image for every post in posts.mjs, Pinterest pins for the guides, and ad creatives.
import { MARK, mark, FINDINGS, finding } from "./cards.mjs";
import { POSTS } from "./posts.mjs";

const GREEN = "#a9c48a";

// Shrinks every .fit element a step at a time until its .fitbox stops overflowing.
const FIT = `<script>document.fonts.ready.then(() => {
  for (const box of document.querySelectorAll('.fitbox')) {
    const els = [...box.querySelectorAll('.fit')];
    // Compare where the content ends with where the box ends; scrollHeight also counts glyph overhang.
    const over = () => {
      const r = box.getBoundingClientRect(), pad = parseFloat(getComputedStyle(box).paddingBottom);
      const kids = [...box.children], first = kids[0].getBoundingClientRect(), last = kids[kids.length - 1].getBoundingClientRect();
      return last.bottom > r.bottom - pad + 1 || first.top < r.top - 1 || box.scrollWidth > box.clientWidth + 1;
    };
    for (let i = 0; i < 40 && over(); i++)
      els.forEach((e) => { e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * 0.95 + 'px'; });
  }
});</script>`;

const shortUrl = (link) =>
  link.startsWith("http") ? link.replace(/^https?:\/\//, "") : `packetcheck.net${link.replace(/#.*/, "").replace(/^\/$/, "")}`;

const foot = (link, deep) => `
<div style="display:flex;justify-content:space-between;align-items:center;gap:24px;margin-top:56px">
  ${mark(28, deep)}<span class="url" style="font-size:24px;${deep ? "" : "color:var(--muted)"};text-align:right">${shortUrl(link)}</span>
</div>`;

const label = (text, color) => `<span style="font-size:28px;font-weight:500;color:${color}">${text}</span>`;

// ---------- Post images, 1080 × 1350 ----------
const TEMPLATES = {
  anatomy: (p) => `
<div class="card card--deep" style="flex-direction:column;padding:84px">
  ${label("What the caller says", GREEN)}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;margin-top:48px">
    <h1 class="fit" style="font-size:132px">${p.head}</h1>
    <div style="margin-top:auto;padding-top:56px">
      ${label("What’s true", GREEN)}
      <p class="lead fit" style="font-size:52px;margin-top:18px;color:var(--on-deep);letter-spacing:-0.015em">${p.sub}</p>
    </div>
  </div>
  ${foot(p.link, true)}
</div>`,

  tool: (p) => `
<div class="card" style="flex-direction:column;padding:84px">
  ${label(/Mac/.test(p.head) ? "Where to look · Mac" : /Quick Assist/.test(p.head) ? "Where to look · Windows" : "Where to look · Windows", "var(--accent)")}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;margin-top:40px">
    <h1 class="fit" style="font-size:128px">${p.head}</h1>
    <ol style="list-style:none;margin-top:auto;padding-top:48px;display:grid;gap:16px">
      ${p.steps.map((s, i) => `<li class="ui fit" style="display:flex;gap:28px;align-items:baseline;padding:38px 40px;font-size:44px;line-height:1.25;letter-spacing:-0.01em">
        <span style="font-weight:500;color:var(--accent);min-width:1em">${i + 1}</span><span>${s.replace(/<code>/g, '<code style="font-family:var(--mono);font-size:0.86em">')}</span></li>`).join("")}
    </ol>
  </div>
  ${foot(p.link)}
</div>`,

  helper: (p) => `
<div class="card card--field" style="flex-direction:column;padding:84px">
  ${label("For the family helper", "rgba(255,255,255,0.8)")}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;margin-top:40px">
    <h1 class="fit" style="font-size:136px">${p.head}</h1>
    <p class="lead fit" style="font-size:54px;margin-top:44px;opacity:0.92;letter-spacing:-0.015em">${p.sub}</p>
  </div>
  ${foot(p.link, true)}
</div>`,

  myth: (p) => `
<div class="card" style="flex-direction:column">
  <div class="fitbox" style="height:560px;flex:none;overflow:hidden;display:flex;flex-direction:column;padding:84px 84px 56px">
    ${label("Myth", "var(--muted)")}
    <h1 class="fit" style="font-size:116px;margin-top:auto;color:var(--muted)">${p.head}</h1>
  </div>
  <div class="card--field" style="height:790px;flex:none;display:flex;flex-direction:column;padding:56px 84px 84px">
    <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column">
      ${label("Fact", "rgba(255,255,255,0.8)")}
      <p class="lead fit" style="font-size:72px;margin-top:auto;letter-spacing:-0.025em;line-height:1.1;font-weight:500">${p.sub}</p>
    </div>
    ${foot(p.link, true)}
  </div>
</div>`,

  build: (p) => `
<div class="card" style="flex-direction:column;padding:84px">
  ${label("PacketCheck", "var(--accent)")}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;margin-top:40px">
    <h1 class="fit" style="font-size:140px">${p.head}</h1>
    <div class="ui" style="margin-top:auto;padding:48px 52px">
      <p class="lead fit" style="font-size:52px;letter-spacing:-0.015em">${p.sub}</p>
    </div>
  </div>
  ${foot(p.link)}
</div>`,
};

const POST_CARDS = POSTS.map((p) => ({
  name: `p${String(p.n).padStart(2, "0")}-${p.k}`,
  dir: "posts",
  w: 1080,
  h: 1350,
  html: () => TEMPLATES[p.k](p) + FIT,
}));

// ---------- Pinterest pins for the guides, 1000 × 1500 ----------
const PIN_DATA = [
  ["someone-accessed-my-computer", "Someone accessed my computer. What now?", ["Disconnect from the internet", "Call your bank on the number on your card", "Change passwords from another device", "Remove the remote-control app"], "deep"],
  ["help-a-parent", "How to help a parent after a tech support scam", ["Start with “it’s not your fault”", "Call the bank together", "Change their email password first", "Check their PC from your phone"], "field"],
  ["tech-support-scam-signs", "Is it a tech support scam?", ["A call about your computer you didn’t expect", "A pop-up with a phone number", "A request to install AnyDesk or similar", "Payment by gift card or crypto"], ""],
  ["refund-scam", "The refund scam, step by step", ["A fake renewal email", "A “refund” that needs remote access", "Too much money appears", "They ask for it back in gift cards"], "deep"],
  ["quick-assist-scam", "Asked to open Quick Assist?", ["It’s built into Windows, and real", "Scam callers ask for the code too", "It can’t reconnect on its own", "Check what they installed"], "field"],
  ["remove-anydesk", "How to remove AnyDesk completely", ["Note when they connected", "Uninstall from Installed apps", "Check services.msc", "Delete the leftover folders"], ""],
  ["remove-teamviewer", "How to remove TeamViewer after a scam call", ["Read Connections_incoming.txt", "Uninstall and tick Remove settings", "Delete QuickSupport from Downloads", "Check services.msc"], "deep"],
  ["remove-ultraviewer", "How to remove UltraViewer", ["Close it near the clock", "Uninstall from Installed apps", "Check services.msc", "Check Startup apps"], "field"],
  ["remove-screenconnect", "How to remove ScreenConnect after a scam", ["Look for “ScreenConnect Client (…)”", "Uninstall every copy", "Check services.msc", "Delete the “invoice” that installed it"], ""],
  ["check-remote-access", "Is someone remotely accessing your computer?", ["Remote-control apps", "Remote Desktop", "Live connections", "Startup items and admin accounts"], "deep"],
  ["read-netstat", "How to read netstat: what’s normal", ["The four columns", "Lines you can ignore", "Ports worth a look", "Finding the program behind a line"], ""],
];

const PINS = PIN_DATA.map(([slug, title, items, tone]) => {
  const deep = tone === "deep" || tone === "field";
  const cls = tone ? `card card--${tone}` : "card";
  return {
    name: `pin-${slug}`,
    dir: "pins",
    w: 1000,
    h: 1500,
    html: () => `
<div class="${cls}" style="flex-direction:column;padding:80px">
  ${label("Free guide", deep ? (tone === "deep" ? GREEN : "rgba(255,255,255,0.8)") : "var(--accent)")}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;margin-top:36px">
    <h1 class="fit" style="font-size:140px">${title}</h1>
    <ol style="list-style:none;margin-top:auto;padding-top:48px;display:grid;gap:14px">
      ${items.map((t, i) => `<li class="fit" style="display:flex;gap:24px;align-items:baseline;font-size:52px;line-height:1.2;letter-spacing:-0.015em;padding:28px 0;${i ? `border-top:1px solid ${deep ? "rgba(255,255,255,0.22)" : "var(--ui-line)"}` : ""}">
        <span style="font-weight:500;${deep ? "opacity:0.7" : "color:var(--accent)"}">${i + 1}</span><span>${t}</span></li>`).join("")}
    </ol>
  </div>
  ${foot("/guides", deep)}
</div>${FIT}`,
  };
});

// ---------- Ad creatives: four ideas, three sizes ----------
// Aimed at the family helper and IT shops, never styled like a system warning.
const SCRIPT_HEAD = `<span class="t-dim">&lt;#</span>
  PacketCheck quick scan for Windows.

  Read-only: it looks, it changes nothing,
  and it sends nothing anywhere.
<span class="t-dim">#&gt;</span>`;
const UI = {
  helper: () => `<div class="ui" style="overflow:hidden">${finding(FINDINGS[2], { evidence: false })}</div>`,
  leftover: () => `<div class="ui" style="overflow:hidden">${finding(FINDINGS[2], { evidence: false })}</div>`,
  readable: () => `<div class="term" style="padding:1.1em 1.3em;font-size:0.82em">${SCRIPT_HEAD}</div>`,
  shop: () => `<div class="ui" style="overflow:hidden">${finding(FINDINGS[1], { evidence: false, action: true })}</div>`,
};

const AD_IDEAS = [
  { id: "helper", tone: "field", kicker: "For the family helper", head: "Mom let a “support” caller into her PC?", sub: "She runs a free 30-second check. You read the result on your phone.", cta: "Run the free check" },
  { id: "leftover", tone: "deep", kicker: "After a scam call", head: "Deleted AnyDesk? The service may still be running.", sub: "A free, read-only check for remote-control apps, Remote Desktop and startup items.", cta: "Check in 30 seconds" },
  { id: "readable", tone: "", kicker: "Free · read-only · nothing uploaded", head: "A scan you can read before you run it.", sub: "The scanner is a plain text file. Open it in Notepad first. Every line is on GitHub.", cta: "See how it works" },
  { id: "shop", tone: "deep", kicker: "For repair shops and IT helpers", head: "A remote‑access check at intake.", sub: "Thirty seconds per computer. Plain-English reports. $5 a month for 150 AI checks.", cta: "See pricing" },
];

const SIZES = [
  ["1080x1080", 1080, 1080, 104, 36, 72],
  ["1200x628", 1200, 628, 84, 30, 60],
  ["1080x1920", 1080, 1920, 128, 44, 84],
];

const ADS = AD_IDEAS.flatMap((a) =>
  SIZES.map(([size, w, h, hs, ss, pad]) => {
    const deep = !!a.tone;
    const wide = w > h * 1.5;
    // The vertical size keeps the top 250 px and bottom 340 px clear for app buttons.
    const safe = h === 1920 ? "padding-top:250px;padding-bottom:340px" : "";
    return {
      name: `ad-${a.id}-${size}`,
      dir: "ads",
      w,
      h,
      html: () => `
<div class="card ${a.tone ? `card--${a.tone}` : ""}" style="flex-direction:column;padding:${pad}px;${safe}">
  ${label(a.kicker, deep ? (a.tone === "deep" ? GREEN : "rgba(255,255,255,0.8)") : "var(--accent)").replace("font-size:28px", `font-size:${Math.round(ss * 0.82)}px`)}
  <div class="fitbox" style="flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:${wide ? "center" : "flex-end"};margin-top:${Math.round(pad / 2)}px">
    ${wide ? "" : `<div class="fit" style="font-size:${ss}px;margin-bottom:auto;padding-bottom:${pad / 2}px">${UI[a.id]()}</div>`}
    <h1 class="fit" style="font-size:${hs}px;max-width:${wide ? 1080 : 940}px">${a.head}</h1>
    <p class="lead fit" style="font-size:${ss}px;margin-top:${Math.round(ss * 0.8)}px;max-width:${wide ? 900 : 880}px;${deep ? "opacity:0.88" : ""}">${a.sub}</p>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:${Math.round(pad * 0.6)}px">
    ${mark(Math.round(ss * 0.8), deep)}
    <span style="font-size:${Math.round(ss * 0.8)}px;font-weight:500;padding:0.6em 1.1em;border-radius:8px;${deep ? "background:#e8e6e0;color:var(--ink)" : "background:var(--accent);color:#fff"}">${a.cta}</span>
  </div>
</div>${FIT}`,
    };
  }),
);

export const THIRD = [...POST_CARDS, ...PINS, ...ADS];
export { MARK };
