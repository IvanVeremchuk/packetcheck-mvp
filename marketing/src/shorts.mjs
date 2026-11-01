// Voiced vertical shorts (1080 × 1920): one topic each, on-screen text matching the voice.
// Voice: Piper TTS with the public-domain LJSpeech voice, installed in marketing/.tools.
//   node marketing/src/shorts.mjs            all shorts
//   node marketing/src/shorts.mjs anydesk    one short
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open } from "./render.mjs";
import { mark } from "./cards.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const PIPER = join(root, ".tools", "venv", "bin", "piper");
const VOICE = join(root, ".tools", "voices", "en_US-ljspeech-high.onnx");
const OUT = join(root, "video", "shorts");
const BUILD = join(here, "build", "shorts");
const W = 1080, H = 1920, FPS = 30, ANIM = 0.8;

// Spoken words differ from written ones where the voice would misread them.
const SCAN = { head: "Or check it all in 30 seconds.", sub: "Free. Read‑only. Nothing uploaded.", say: "Or check everything in thirty seconds with Packet Check. It's free, read only, and nothing is uploaded.", tone: "field" };
const END = { end: true, say: "Packet check dot net. And nobody from Packet Check will ever call you.", tone: "deep" };

export const SHORTS = [
  {
    id: "anydesk",
    title: "Deleted AnyDesk after a scam call? Check this.",
    link: "/guides/remove-anydesk",
    scenes: [
      { head: "Deleted AnyDesk after a scam call?", say: "Deleted Any Desk after a scam call?", tone: "deep" },
      { head: "The icon is gone. The service may not be.", sub: "AnyDesk installs a service that starts with Windows.", say: "The icon might be gone. But Any Desk installs a service that starts with Windows, and that's the part a scammer needs." },
      { head: "Check three places", steps: ["Settings → Apps → Installed apps", "<code>services.msc</code> → AnyDesk Service", "The <code>%ProgramData%\\AnyDesk</code> folder"], say: "Check three places. Installed apps. The Any Desk service, in services dot M S C. And the leftover settings folder." },
      SCAN, END,
    ],
  },
  {
    id: "teamviewer",
    title: "Used TeamViewer with a “support” caller? Remove it properly.",
    link: "/guides/remove-teamviewer",
    scenes: [
      { head: "A “support” caller used TeamViewer?", say: "Did a support caller ask you to use Team Viewer?", tone: "deep" },
      { head: "Two versions. Check both.", sub: "QuickSupport runs without installing. The full app can link your PC to their account.", say: "Scammers use two versions. Quick Support runs without installing. The full app can link your computer to their account." },
      { head: "See when they connected", sub: "<code>Connections_incoming.txt</code> in the TeamViewer folder lists each session.", say: "First, the file called connections incoming, in the Team Viewer folder, lists when they connected. Take a photo of it for your bank." },
      { head: "Then remove it", steps: ["Uninstall, and tick <b>Remove settings</b>", "Delete <code>TeamViewerQS.exe</code> from Downloads", "Check <code>services.msc</code>"], say: "Then uninstall it, and tick remove settings. Delete Quick Support from your downloads folder. And check services." },
      END,
    ],
  },
  {
    id: "screenconnect",
    title: "Opened an “invoice” you didn’t expect? Check for ScreenConnect.",
    link: "/guides/remove-screenconnect",
    scenes: [
      { head: "Opened an “invoice” you didn’t expect?", say: "Opened an invoice you weren't expecting?", tone: "deep" },
      { head: "Some install ScreenConnect.", sub: "Once installed, it needs no code and no click to connect.", say: "Some of them install Screen Connect, a remote control app. Once it's installed, they can connect without a code, and without you clicking anything." },
      { head: "Look in Installed apps", steps: ["“ScreenConnect Client (…)”", "Uninstall every copy", "Delete the file that installed it"], say: "Look in installed apps for Screen Connect Client, followed by a long code. Uninstall every copy, and delete the file that installed it." },
      SCAN, END,
    ],
  },
  {
    id: "refund",
    title: "“We refunded too much” is a scam. Here’s how it works.",
    link: "/guides/refund-scam",
    scenes: [
      { head: "“We refunded too much. Please send it back.”", say: "We refunded too much. Please send back the difference.", tone: "deep" },
      { head: "No money was sent to you.", sub: "They moved your own money between accounts, or edited the page on your screen.", say: "No money was sent to you. They moved your own money between your accounts, or edited the page on your screen." },
      { head: "Then they ask for gift cards.", sub: "Or crypto, or a wire transfer. No real company works this way.", say: "Then they ask for gift cards, crypto, or a wire transfer. No real company works this way." },
      { head: "If you sent money", steps: ["Call your bank, on the number on your card", "Gift cards: call the card company now", "Report it at reportfraud.ftc.gov"], say: "If you sent money, call your bank on the number on your card. For gift cards, call the card company right away. Then report it." },
      END,
    ],
  },
  {
    id: "quick-assist",
    title: "A caller asked you to open Quick Assist? Watch this.",
    link: "/guides/quick-assist-scam",
    scenes: [
      { head: "A caller asked you to open Quick Assist?", say: "A caller asked you to open Quick Assist?", tone: "deep" },
      { head: "It’s real. So is the scam.", sub: "In 2024 Microsoft warned about callers posing as IT support and asking people to open it.", say: "Quick Assist is Microsoft's own app. In 2024, Microsoft warned that criminals were calling people, posing as I T support, and asking them to open it." },
      { head: "It can’t reconnect on its own.", sub: "The risk is what they installed while it was open.", say: "Quick Assist can't reconnect without a new code from you. The risk is what they installed while it was open." },
      SCAN, END,
    ],
  },
  {
    id: "popup",
    title: "Scam pop-up won’t close? Ten seconds.",
    link: "/guides/tech-support-scam-signs",
    scenes: [
      { head: "A pop‑up says “call this number”?", say: "A pop up says your computer is blocked, and to call a number?", tone: "deep" },
      { head: "It’s a web page.", sub: "Microsoft’s error messages never include a phone number.", say: "It's just a web page. Microsoft's error messages never include a phone number." },
      { head: "Close it in ten seconds", steps: ["Press Ctrl + Shift + Esc", "Select your browser", "Click End task"], say: "Press control, shift, escape. Select your browser. Click end task." },
      { head: "Don’t restore the old tabs.", sub: "If you didn’t call the number, that’s usually all you need to do.", say: "When you reopen the browser, don't restore the old tabs. If you didn't call the number, that's usually all you need to do.", tone: "field" },
      END,
    ],
  },
  {
    id: "help-a-parent",
    title: "Your mom let a scammer into her computer. Do this.",
    link: "/guides/help-a-parent",
    scenes: [
      { head: "Your mom let a scammer into her computer.", say: "Your mom just told you she let a scammer into her computer.", tone: "deep" },
      { head: "Start with “it’s not your fault.”", sub: "Shame stops people reporting it.", say: "Start with: it's not your fault. Shame stops people from reporting it.", tone: "field" },
      { head: "Then, in order", steps: ["Turn off the Wi‑Fi", "Call the bank together", "Change her email password from a phone"], say: "Then, in order. Turn off the wifi. Call the bank together. And change her email password, from a phone." },
      { head: "Check her PC from your phone.", sub: "She runs the free 30‑second scan and sends you the report.", say: "Then check her computer from your phone. She runs the free thirty second scan, and sends you the report." },
      END,
    ],
  },
  {
    id: "microsoft-calling",
    title: "“Hello, this is Microsoft.” It isn’t.",
    link: "/guides/tech-support-scam-signs",
    scenes: [
      { head: "“Hello, this is Microsoft.”", say: "Hello, this is Microsoft. Your computer is sending us errors.", tone: "deep" },
      { head: "Microsoft doesn’t call.", sub: "Nobody can see your computer from a phone line.", say: "Microsoft does not make these calls. Nobody can see your computer from a phone line." },
      { head: "What they want next", steps: ["You to install AnyDesk or similar", "You to log into your bank", "Payment in gift cards"], say: "What they want next: for you to install a remote control app, log into your bank, and pay in gift cards." },
      { head: "Hang up.", sub: "Already let them in? There’s a free first‑hour checklist.", say: "Hang up. If you already let them in, there's a free first hour checklist.", tone: "field" },
      END,
    ],
  },
  {
    id: "remote-desktop",
    title: "Is Remote Desktop on? Check in 20 seconds.",
    link: "/guides/check-remote-access",
    scenes: [
      { head: "Is Remote Desktop on?", say: "Is Remote Desktop switched on, on your computer?", tone: "deep" },
      { head: "It lets another computer sign in to yours.", sub: "Useful at work. Rarely needed at home.", say: "Remote Desktop lets another computer sign in to yours. Useful at work. Rarely needed at home." },
      { head: "Check in 20 seconds", steps: ["Open Settings", "System → Remote Desktop", "Off, unless you use it"], say: "Open settings. Then system, then remote desktop. If you don't use it, turn it off." },
      SCAN, END,
    ],
  },
  {
    id: "read-it-first",
    title: "A security scan you can read before you run it.",
    link: "/docs",
    scenes: [
      { head: "Would you run a stranger’s program after a scam?", say: "After a scam call, would you download a stranger's program?", tone: "deep" },
      { head: "Neither would we.", sub: "So the PacketCheck scanner is a plain text file.", say: "Neither would we. So the Packet Check scanner is a plain text file." },
      { head: "Open it in Notepad first.", term: true, say: "Open it in Notepad and read it first. It looks, it changes nothing, and it sends nothing anywhere." },
      { head: "Every line is on GitHub.", sub: "Free. Read‑only. Nothing uploaded.", say: "Every line is public on GitHub. It's free, and nothing is uploaded.", tone: "field" },
      END,
    ],
  },
];

const TERM = `<span class="t-dim">&lt;#</span>
  PacketCheck quick scan
  for Windows.

  Read-only: it looks, it
  changes nothing, and it
  sends nothing anywhere.
<span class="t-dim">#&gt;</span>`;

const STYLE = `<style>
@keyframes up { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: none; } }
.in { animation: up 0.55s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
.d1 { animation-delay: 0.12s; } .d2 { animation-delay: 0.22s; } .d3 { animation-delay: 0.32s; } .d4 { animation-delay: 0.42s; }
code { font-family: var(--mono); font-size: 0.84em; }
</style>`;

// Scene layout keeps the top 250 px and bottom 340 px clear of app buttons.
function sceneHtml(s, short) {
  const tone = s.tone ?? "";
  const deep = tone === "deep" || tone === "field";
  const cls = tone ? `card card--${tone}` : "card";
  const kicker = deep && tone === "deep" ? "#a9c48a" : deep ? "rgba(255,255,255,0.8)" : "var(--accent)";
  if (s.end) {
    return `${STYLE}<div class="${cls}" style="flex-direction:column;justify-content:center;padding:250px 84px 340px">
  <div class="in">${mark(60, true)}</div>
  <h1 class="in d1" style="font-size:118px;margin-top:64px">packetcheck.net</h1>
  <p class="lead in d2" style="font-size:54px;margin-top:40px;color:var(--on-deep-muted)">Free · read‑only · nothing uploaded</p>
  <p class="lead in d3" style="font-size:60px;margin-top:80px;letter-spacing:-0.015em">Nobody from PacketCheck will ever call you.</p>
</div>`;
  }
  const steps = s.steps
    ? `<ol style="list-style:none;display:grid;gap:18px;margin-top:64px">${s.steps.map((t, i) => `<li class="ui in d${i + 2}" style="display:flex;gap:30px;align-items:baseline;padding:44px 48px;font-size:58px;line-height:1.2;letter-spacing:-0.015em"><span style="font-weight:500;color:var(--accent)">${i + 1}</span><span>${t}</span></li>`).join("")}</ol>`
    : "";
  const term = s.term ? `<div class="term in d2" style="margin-top:64px;padding:48px 52px;font-size:42px">${TERM}</div>` : "";
  const sub = s.sub ? `<p class="lead in d2" style="font-size:64px;margin-top:52px;letter-spacing:-0.015em;${deep ? "opacity:0.9" : ""}">${s.sub}</p>` : "";
  return `${STYLE}<div class="${cls}" style="flex-direction:column;justify-content:center;padding:250px 84px 340px">
  <span class="in" style="font-size:42px;font-weight:500;color:${kicker}">${short.kicker ?? "PacketCheck"}</span>
  <h1 class="in d1" style="font-size:${s.steps || s.term ? 128 : 152}px;margin-top:40px">${s.head}</h1>
  ${sub}${steps}${term}
</div>`;
}

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ["pipe", "pipe", "pipe"] }).toString();
const duration = (f) => Number(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).trim());
const srtTime = (t) => {
  const ms = Math.round(t * 1000);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

async function make(b, short) {
  const dir = join(BUILD, short.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  short.kicker = short.kicker ?? "After a scam call";
  let list = "", srt = "", t = 0;
  const audio = [];
  for (const [i, s] of short.scenes.entries()) {
    const wav = join(dir, `s${i}.wav`);
    execFileSync(PIPER, ["-m", VOICE, "-f", wav, "--sentence-silence", "0.2", "--length-scale", "0.88"], { input: s.say, stdio: ["pipe", "ignore", "ignore"] });
    const said = duration(wav);
    const dur = said + (s.end ? 1.2 : 0.45);
    audio.push({ wav, dur });
    srt += `${i + 1}\n${srtTime(t + 0.05)} --> ${srtTime(t + said)}\n${s.say.replace(/Packet Check/g, "PacketCheck").replace(/packet check dot net/gi, "packetcheck.net").replace(/Any Desk/g, "AnyDesk").replace(/Team Viewer/g, "TeamViewer").replace(/Screen Connect/g, "ScreenConnect").replace(/services dot M S C/g, "services.msc").replace(/I T /g, "IT ")}\n\n`;
    t += dur;

    const card = { name: `short-${short.id}-${i}`, w: W, h: H, html: () => sceneHtml(s, short) };
    await open(b, card);
    const frames = Math.round(ANIM * FPS);
    for (let f = 0; f <= frames; f++) {
      await b.page("Runtime.evaluate", { expression: `document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${(f / FPS) * 1000}; })` });
      const { data } = await b.page("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      const file = join(dir, `s${i}-${String(f).padStart(3, "0")}.jpg`);
      writeFileSync(file, Buffer.from(data, "base64"));
      list += `file '${file}'\nduration ${f === frames ? (dur - ANIM).toFixed(3) : (1 / FPS).toFixed(4)}\n`;
    }
    if (i === short.scenes.length - 1) list += `file '${join(dir, `s${i}-${String(frames).padStart(3, "0")}.jpg`)}'\n`;
  }
  writeFileSync(join(dir, "frames.txt"), list);

  // Each scene's speech, padded with silence to the scene's length, then joined.
  const inputs = audio.flatMap((a) => ["-i", a.wav]);
  const pads = audio.map((a, i) => `[${i}:a]aresample=48000,apad=whole_dur=${a.dur.toFixed(3)}[a${i}]`).join(";");
  const joined = audio.map((_, i) => `[a${i}]`).join("") + `concat=n=${audio.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5[out]`;
  const voice = join(dir, "voice.m4a");
  sh("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", `${pads};${joined}`, "-map", "[out]", "-c:a", "aac", "-b:a", "160k", voice]);

  mkdirSync(OUT, { recursive: true });
  const mp4 = join(OUT, `short-${short.id}.mp4`);
  sh("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "frames.txt"), "-i", voice,
    "-vf", `fps=${FPS},format=yuv420p`, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-c:a", "copy", "-shortest", "-movflags", "+faststart", mp4]);
  writeFileSync(join(OUT, `short-${short.id}.srt`), srt);
  console.log(`${short.id}: ${duration(mp4).toFixed(1)} s`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(PIPER) || !existsSync(VOICE)) throw new Error("Piper or the voice is missing; see marketing/README.md.");
  const only = process.argv.slice(2);
  const b = await launch();
  try {
    for (const short of SHORTS.filter((s) => !only.length || only.includes(s.id))) await make(b, short);
  } finally {
    await b.close();
  }
}
