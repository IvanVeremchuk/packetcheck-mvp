# PacketCheck marketing kit

Made on 30 October 2026, in three rounds. Nothing here has been posted, sent or deployed.

## Start here (15 minutes)

1. Read [GOAL.md](GOAL.md): the goal (100 paying customers and $300 a month by 31 January 2027),
   the funnel maths behind it, and the milestones.
2. Read [PLAN.md](PLAN.md): who we market to, the channels in order, a 30-day calendar and what to measure.
3. Skim [BRAND.md](BRAND.md): voice, words to avoid, colours, and the claims we can and cannot make.
4. Open [copy/posts-90-days.md](copy/posts-90-days.md): 65 posts with images, one per weekday until 29 January.
5. Look through `images/`, `video/` and `print/`.
6. Review the site changes (below), then commit and deploy when happy.

## What's in the folder

| Path | What |
|------|------|
| `PLAN.md` | Positioning, audiences, channels, 30-day calendar, metrics, rules |
| `BRAND.md` | Voice, word list, colours, type, pictures, allowed claims |
| `copy/launch.md` | Show HN post and first comment, Product Hunt listing, Indie Hackers post |
| `copy/social.md` | 8 weekly posts for X, Bluesky, Mastodon and LinkedIn, each with an image |
| `copy/replies.md` | Reddit and forum reply templates (help first, disclose always) |
| `copy/outreach.md` | Emails to creators, local TV, libraries, credit unions |
| `copy/video.md` | Shot list for a 30 s Windows recording and a 60 s talking video |
| `images/og.png` | Share image (1200 × 630), also installed on the site |
| `images/x-*.png` | 16:9 posts (1600 × 900) |
| `images/sq-*.png` | Square posts (1080 × 1080) |
| `images/ph-*.png` | Product Hunt gallery (1270 × 760) |
| `images/handout-letter.pdf` / `.png` | Printable one-page "first hour" handout, US Letter |
| `video/demo-checker.mp4` / `.gif` | 13 s silent demo of the real checker reading a scam-PC report |
| `video/demo-report.txt` | The example report used in the video (made up, realistic) |
| `copy/media-captions.md` | Captions and where to upload the second batch (below) |
| `images/brand/` | Profile pictures, X header, LinkedIn banner, YouTube banner, transparent icon |
| `images/carousel/` | 7-slide carousel "The apps a fake support caller asks you to install" (1080 × 1350) + `carousel-linkedin.pdf` |
| `images/stories/` | 4 stories (1080 × 1920) with the app's own UI areas kept clear |
| `images/infographic/` | "Six places a remote connection shows itself", 16:9 and 4:5 |
| `video/promo-vertical-1080x1920.mp4` | 21 s animated promo for Reels, Shorts, TikTok |
| `video/promo-square-1080x1080.mp4` | 21 s animated promo for LinkedIn, Instagram and X feeds |
| `video/promo-landscape-1920x1080.mp4` | 30 s: animated opening, the real checker demo, end card |
| `GOAL.md` | The goal, funnel maths, milestones, and optional product changes that would raise income |
| `copy/posts-90-days.md` / `.csv` | 65 posts, Monday to Friday for 13 weeks, with UTM links; the CSV is for Buffer or Hootsuite |
| `images/posts/` | One 1080 × 1350 image per post (65) |
| `images/pins/` | 11 Pinterest pins (1000 × 1500), one per guide |
| `images/ads/` | 4 ad ideas × 3 sizes (1080 × 1080, 1200 × 628, 1080 × 1920) |
| `video/shorts/` | 10 voiced shorts (25 to 32 s, 1080 × 1920) with `.srt` captions |
| `copy/shorts.md` | Titles, descriptions, pinned comments and a Tue/Fri schedule for the shorts |
| `copy/ads.md` | Google and Bing search campaign (5 ad groups, keywords, checked ad text), Reddit and Meta |
| `copy/partners.md` | Pitches for repair shops, IT companies, fraud units, caregiving newsletters, podcasts; a 30-minute library class |
| `copy/emails.md` | Welcome and follow-up emails for sign-ups, and after a purchase |
| `copy/articles.md` | Two long-form articles: one for developers, one for the family helper |
| `copy/replies.md` | Now ten reply templates (refund scam, pop-ups, invoices, Quick Assist, "should I wipe it") |
| `print/` | Fridge card (4 per page), library class flyer, noticeboard flyer with tear-offs, repair-shop counter sign, press fact sheet; PDF and PNG |
| `src/` | The scripts that make all of this; edit the data and re-run (commands below) |

## Changes made to the website (not deployed)

- **Eleven guide pages** at `/guides`, targeting the searches people make right after a scam:
  the first hour, helping a parent, spotting the scam and closing the pop-up, the refund scam,
  Quick Assist, removing AnyDesk, TeamViewer, UltraViewer and ScreenConnect, checking by hand,
  and reading netstat. Each has its own share image, and each page links to the next four.
- **Share image** for every page (`opengraph-image.png`), plus `sitemap.xml` and `robots.txt`.
- **"Nobody from PacketCheck will ever call you"** in the FAQ and the footer, plus a Guides link.
- **Funnel analytics:** `scanner_downloaded`, `command_copied` and `paste_checked` PostHog events.
  Only the result's shape (format, verdict, number of findings) is recorded, never the pasted text.
- **Site icon:** the default Next.js favicon is replaced with the PacketCheck mark (tab icon, app icon, home-screen icon).
- **Guide share images:** each guide shows its own title card when its link is shared.
- **Scanner rules:** now catch UltraViewer, HopToDesk, AeroAdmin, ToDesk, Iperius, Getscreen.me
  and a running Microsoft Quick Assist session (Windows script, Mac/Linux script and browser rules).

## Remaking the images and video

The images use the site's typeface from its last build, so run `npm run build` in `frontend/` once
before the first render (or name another build folder with `PC_SITE_BUILD=/path/to/.next`).

```bash
node marketing/src/render.mjs              # all images, or name some: node marketing/src/render.mjs og sq-1-steps
node marketing/src/render.mjs carousel     # one group: brand, carousel, stories, infographic, guides
node marketing/src/pdf.mjs                 # carousel PNGs → carousel-linkedin.pdf
node marketing/src/video.mjs               # checker recording; needs the dev server: npm --prefix frontend run dev
node marketing/src/video2.mjs              # animated promos: vertical, square, landscape (landscape reuses the recording)
node marketing/src/render.mjs posts pins ads   # post images, Pinterest pins, ad creatives
node marketing/src/posts-export.mjs        # posts.mjs → copy/posts-90-days.md and .csv
node marketing/src/shorts.mjs              # voiced shorts (or name one: node marketing/src/shorts.mjs refund)
node marketing/src/shorts-export.mjs       # shorts.mjs → copy/shorts.md
node marketing/src/print.mjs               # print pieces → print/*.pdf and .png
node marketing/src/shoot.mjs /guides 375 out.png   # screenshot a site page from the dev server, PostHog blocked
```

To change a post, edit its entry in `src/posts.mjs`, then run the render and export commands; the
image and the caption come from the same line, so they can't drift apart.

**Tools installed for this (all on this Mac, nothing in the repo):** `qrencode` and Python 3.12 via
Homebrew; Piper text-to-speech and the public-domain LJSpeech voice in `marketing/.tools/`
(git-ignored). To set it up again:

```bash
brew install qrencode python@3.12
```

```bash
/opt/homebrew/bin/python3.12 -m venv marketing/.tools/venv && marketing/.tools/venv/bin/pip install piper-tts
```

Then download `en_US-ljspeech-high.onnx` and `.onnx.json` from the `rhasspy/piper-voices`
repository on Hugging Face into `marketing/.tools/voices/`.

Needs Google Chrome and ffmpeg (both already on this Mac). The video script blocks PostHog so
test runs never reach your analytics.

## Worth doing next

- Sign the Windows script, or at least test it on a real Windows PC before any launch post.
- Product: Remote Desktop is reported twice (as an open port and as a setting); merge them.
- Product: flag new admin accounts with names like "support" or "helpdesk"; scammers create them.
- The home page says the checker sorts lines into "expected, worth a look and red", but the
  app's labels are "High" and "Check". Pick one wording for both.
- **Listen to the ten shorts before posting.** The voice is generated; fix any word it says
  oddly by editing `say` in `src/shorts.mjs` (spell it as it sounds) and re-running that short.
- **Try the removal guides on a real Windows PC.** The steps and folder names (AnyDesk's
  `connection_trace.txt`, TeamViewer's `Connections_incoming.txt`, the ScreenConnect Client name)
  match how these apps are known to work, but each app changes between versions.
- **Fill in the blanks** on the press fact sheet (contact) and decide whether to publish a
  `/press` page with the images.
