// Writes the post library as a readable calendar (Markdown) and a CSV for scheduling tools.
// node marketing/src/posts-export.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { POSTS, URL } from "./posts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const copy = join(here, "..", "copy");

const PILLAR = {
  anatomy: "Scam anatomy",
  tool: "Where to look",
  helper: "For the family helper",
  myth: "Myth and fact",
  build: "PacketCheck",
};
const TAGS = {
  anatomy: "#ScamAwareness #TechSupportScam #FraudPrevention",
  tool: "#TechTips #WindowsTips #CyberSafety",
  helper: "#ScamAwareness #ElderFraud #FamilyTech",
  myth: "#ScamAwareness #CyberSafety #TechSupportScam",
  build: "#OpenSource #BuildInPublic #CyberSafety",
};

const img = (p) => `images/posts/p${String(p.n).padStart(2, "0")}-${p.k}.png`;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const plain = (s) => s.replace(/<[^>]+>/g, "");

let md = `# 13-week post library

65 posts, one each weekday from Monday 2 November 2026 to Friday 29 January 2027. Every post has a
1080 × 1350 image in \`images/posts/\` that works on Instagram, LinkedIn, Facebook, Threads and X.
Nothing here has been posted.

**Weekly rhythm**

| Day | Pillar | Why |
|-----|--------|-----|
| Mon | Scam anatomy: a line scammers really use, and what's true | Recognizable, shareable, stops the next call |
| Tue | Where to look: three checks for one tool or setting | Useful to save; sends people to the removal guides |
| Wed | For the family helper | The people most likely to pay (Pro) and to forward |
| Thu | Myth and fact | Quick to read, easy to share |
| Fri | PacketCheck: trust, new guides, pricing | The only day that sells, and it sells gently |

**How to post**

- The caption below fits X with the link. Use the same caption everywhere else; add the hashtags on
  Instagram and LinkedIn only.
- Instagram doesn't allow links in captions: end with "Link in bio" and point the bio link at the
  same page.
- Each link carries \`utm_source\` (change it to the network: \`x\`, \`linkedin\`, \`ig\`, \`fb\`,
  \`threads\`, \`bsky\`) and \`utm_campaign=pNN\`, so PostHog shows which post brought each visit.
- \`posts-90-days.csv\` has the same posts in rows for Buffer, Hootsuite or a spreadsheet.

`;

let week = 0;
for (const p of POSTS) {
  if (p.week !== week) {
    week = p.week;
    md += `\n## Week ${week}\n`;
  }
  md += `
### ${day(p.date)} · ${PILLAR[p.k]} · p${String(p.n).padStart(2, "0")}

Image: \`${img(p)}\`

> ${p.text}
>
> ${URL(p.link, "x", p.n)}

Hashtags (Instagram, LinkedIn): ${TAGS[p.k]}
`;
}
writeFileSync(join(copy, "posts-90-days.md"), md);

const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
const rows = [["number", "date", "pillar", "headline", "caption", "link_x", "link_linkedin", "link_instagram_bio", "image", "hashtags"]];
for (const p of POSTS) {
  rows.push([
    `p${String(p.n).padStart(2, "0")}`, p.date, PILLAR[p.k], plain(p.head), p.text,
    URL(p.link, "x", p.n), URL(p.link, "linkedin", p.n), URL(p.link, "ig", p.n), img(p), TAGS[p.k],
  ]);
}
writeFileSync(join(copy, "posts-90-days.csv"), rows.map((r) => r.map(esc).join(",")).join("\n") + "\n");

const long = POSTS.filter((p) => p.text.length + 24 > 280);
console.log(`${POSTS.length} posts written.${long.length ? " Too long for X: " + long.map((p) => p.n).join(", ") : " All fit X with a link."}`);
