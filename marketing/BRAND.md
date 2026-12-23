# PacketCheck brand guide

Short on purpose. Anyone writing a post, an email or a slide should be able to read it in two minutes.

## Voice

**A calm neighbour who fixes computers.** Not a security company, not a hacker, not an alarm.

| We are | We are not |
|--------|-----------|
| Plain: "a program that lets someone control your computer from far away" | Jargon first: "RAT", "C2 beacon", "lateral movement" (use these only for audience 3, and explain them) |
| Specific: "AnyDesk is still installed and starts with Windows" | Vague: "threats detected" |
| Calm: "This is worth a look. Here is what to click." | Alarming: "Your PC is at risk!" |
| Honest about limits: "A clear result means we found nothing in this snapshot." | Over-promising: "Stay 100% protected" |
| Kind to the person who got tricked: "These calls are convincing. It happens to careful people." | Blaming: "Never let strangers into your PC!" |

### Words

- **Use:** check, scan, read-only, remote access, remote-control app, connection, worth a look,
  expected, second opinion, your computer.
- **Avoid:** hacked, infected, compromised, threat, danger, urgent, protect, military-grade,
  AI-powered (say what the AI does: "explains the report in plain words"), cutting-edge, seamless.
- **Never:** "virus scan", "antivirus", "remove malware". We do not remove anything.

### The three lines to reuse everywhere

1. **Is anyone else on your computer?** (the question; headline)
2. **A 30-second, read-only check for remote access. Free, and nothing is uploaded.** (what it is)
3. **Nobody from PacketCheck will ever call you or ask to connect to your computer.** (trust)

## Look

Taken from the site's new look (`frontend/src/app/landing.css`, task 505). Use these exact values.

| Role | Colour | Use |
|------|--------|-----|
| Paper (ground) | `#f3f2ee` | Background of almost everything |
| Card | `#ffffff` | Panels, cards, screens and report panels |
| Sunk | `#e9e7e0` | Quiet areas: notes, examples, a pressed tab |
| Ink | `#15181b` | Text, the logo square, dark sections |
| Muted ink | `#53575c` | Secondary text on paper or card |
| Green (accent) | `#0f6b46` | Buttons, links, the logo dot, large green areas |
| On dark | `#f3f2ee` | Text on ink; `#b9bcc0` for secondary text on ink |
| Line | `#d3d0c7` | Borders of form fields and tables |
| Red (findings only) | `#b3261e` on `#fbe3e0` | Only inside a report, for a real high finding. Never as decoration. |
| Amber (findings only) | `#7a5200` on `#f6e8c4` | Only inside a report: "worth a look" and "We can't say all clear". |
| Green tint (findings only) | `#17663f` on `#dfeee5` | Only inside a report, for "all clear". |

Colour inside a report means "this is about your computer". Examples, notes, limits and errors stay
grey or white, so nobody takes a sample for their own result.

**Type:** Atkinson Hyperlegible Next (Braille Institute, SIL Open Font Licence, free for commercial
use), weights 400 and 700 only. It is served from our own site, never from a font host. Headlines
large and set tight (letter-spacing about −3%); body 17 to 19 px. Monospace only inside real
terminal output.

**Pictures:** the real scanner output and the real checker, cropped close. The 1902 telephone
switchboard photograph (public domain) is the brand's one archival image: an operator connecting
calls by hand is the honest picture of "who is connected to whom". No hooded hackers, no padlocks,
no glowing shields, no binary rain, no stock photos of worried seniors.

**Logo:** the ink square with rounded corners, a paper plug and a green dot, followed by
"PacketCheck" in Atkinson Hyperlegible Next 700. Keep clear space of half the square's height
around it. Never recolour it red.

**Remaking the pictures:** `node marketing/src/render.mjs og brand guides` after one
`npm run build` in `frontend/` (the pictures take the typeface from that build). The site's own
copies are `frontend/src/app/icon.png`, `apple-icon.png`, `favicon.ico`, `opengraph-image.png` and
`twitter-image.png`; the first, fourth and fifth are copies of `images/brand/icon-512.png` and
`images/og.png`, and `favicon.ico` is the same icon at 32 px.

## Claims we can make (all true today)

- Runs on Windows, macOS and Linux.
- Read-only: it changes nothing on the computer.
- The scanner sends nothing; the free check runs in the browser.
- The scanner is plain text and the code is public on GitHub.
- Finishes in a few seconds on a typical computer (we measured ~3 s on a Mac; say "about 30 seconds" including download).
- Free: unlimited scans and browser checks, 3 AI second opinions a month.
- $3 for 10 more AI checks, never expire. $5 a month for 150.
- A failed AI check takes nothing from your count.

## Claims we cannot make

- Any number of users, scans, catches or customers (we have no public figures yet).
- That it finds every backdoor, or that a clear result means the computer is safe.
- That it is endorsed, used or recommended by anyone.
- Anything about other products being worse.
