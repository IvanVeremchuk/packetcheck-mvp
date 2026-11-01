// Writes copy/shorts.md: title, description and schedule for each voiced short.
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SHORTS } from "./shorts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const start = new Date(Date.UTC(2026, 10, 3)); // Tuesday 3 November 2026; then Tuesdays and Fridays
const when = (i) => {
  const d = new Date(start);
  d.setUTCDate(start.getUTCDate() + Math.floor(i / 2) * 7 + (i % 2) * 3);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
};

let md = `# Voiced shorts

Ten vertical videos (1080 × 1920, 25 to 32 seconds) in \`video/shorts/\`, each with a matching
\`.srt\` caption file. Nothing has been uploaded.

**Where:** YouTube Shorts, TikTok, Instagram Reels, Facebook Reels. The same file works on all four.

**Schedule:** Tuesdays and Fridays for five weeks, starting ${when(0)}. Post the same short on every
network the same day.

**Before you upload, listen to each one.** The voice is computer-generated (Piper, with the public-
domain LJSpeech voice). Say so where the platform asks: YouTube and TikTok both have an
"altered or synthetic content" setting, and their rules change; check the current wording when
you upload. Re-record any line that sounds wrong with \`node marketing/src/shorts.mjs <id>\` after
editing the words in \`src/shorts.mjs\`.

**Captions:** upload the \`.srt\` on YouTube (Subtitles → Upload file). TikTok and Instagram make
their own; check them, because they misspell AnyDesk and ScreenConnect.

**Music:** none is baked in. Adding a quiet library track inside each app is allowed and helps
reach; keep it well under the voice.

**Link:** Shorts can't carry clickable links in most places. Put the guide link in the YouTube
description, the TikTok and Instagram bio, and pin a comment with it.

`;

SHORTS.forEach((s, i) => {
  const url = `packetcheck.net${s.link}?utm_source=shorts&utm_campaign=${s.id}`;
  md += `---

## ${i + 1}. ${s.title}

**File:** \`video/shorts/short-${s.id}.mp4\` · **Post:** ${when(i)}

**Description (YouTube, TikTok, Instagram):**

> ${s.scenes.filter((x) => !x.end).map((x) => x.say.replace(/Packet Check/g, "PacketCheck").replace(/Any Desk/g, "AnyDesk").replace(/Team Viewer/g, "TeamViewer").replace(/Screen Connect/g, "ScreenConnect").replace(/services dot M S C/g, "services.msc").replace(/I T /g, "IT ")).join(" ")}
>
> Free guide: ${url}
> Nobody from PacketCheck will ever call you.
>
> #ScamAwareness #TechSupportScam #TechTips

**Pinned comment:** Full step-by-step guide, free: ${url}

`;
});
writeFileSync(join(here, "..", "copy", "shorts.md"), md);
console.log(`${SHORTS.length} shorts written.`);
