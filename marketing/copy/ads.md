# Paid ads kit

Drafts only; no account has been created and nothing has been bought. Start paid ads only after
the Windows script has been tested on a real PC and the guides are live (see `../GOAL.md`).

## The plan in one paragraph

Search ads first, because they reach people at the moment they search, which social ads can't.
Run the same campaign on **Microsoft Ads (Bing)** as well as Google: Bing and Edge are the default
on most Windows PCs, and older users change defaults least. Send every ad to the **guide** that
answers the search, not the home page; the guide links to the scan. Spend **$100 over 3 weeks**,
then keep only ad groups where a paying customer costs less than **$6** (a $3 pack nets $2.61, but
a fair share of buyers come back or go Pro).

## Policy notes before you start

- **Google restricts "third-party technical support" ads.** PacketCheck is a free self-check tool
  and guides, not a support service, but ads near "tech support" searches may be reviewed or
  limited. Never offer to fix, call or connect to anyone's computer in an ad. If an ad is
  disapproved, appeal with a link to the guide and the open-source scanner.
- **Don't use other companies' trademarks in ad text** (AnyDesk, TeamViewer, Microsoft). Using
  them as keywords is normally allowed; putting them in headlines invites complaints.
- **Never look like a warning.** No red, no "alert", no "your computer". Our ads must never look
  like the pop-ups we teach people to close.
- **Meta (Facebook, Instagram):** aim only at the family helper (ages 30 to 55, interests in
  parents and caregiving, or IT). Don't aim scam-themed ads at people over 65; it reads like the
  scam itself and Meta restricts it.

---

## Google and Microsoft search campaign

One campaign, "Search · after the call", five ad groups. Location: US first (then UK, Canada,
Australia). Language: English. Budget: $5 a day. Bidding: Maximize clicks with a $1.50 cap for the
first two weeks, then Maximize conversions once 15 or more `scanner_downloaded` or `paste_checked`
events have been imported as conversions.

### Ad group 1: After the call → `/guides/someone-accessed-my-computer`

Keywords (phrase match):
"someone remotely accessed my computer" · "scammer accessed my computer" · "let a scammer into my computer" ·
"remote access scam what to do" · "scammer had remote access to my computer" · "gave scammer access to my computer"

### Ad group 2: Remove the app → the matching removal guide

Keywords (phrase match), each with its own final URL:
"remove anydesk completely" · "uninstall anydesk after scam" → `/guides/remove-anydesk` ·
"remove teamviewer after scam" → `/guides/remove-teamviewer` ·
"remove ultraviewer" → `/guides/remove-ultraviewer` ·
"remove screenconnect client" · "screenconnect scam" → `/guides/remove-screenconnect`

### Ad group 3: Check by hand → `/guides/check-remote-access`

"how to check if someone is remotely accessing my computer" · "check for remote access on my pc" ·
"is someone controlling my computer" · "how to tell if my computer is being remotely accessed"

### Ad group 4: Family helper → `/guides/help-a-parent`

"parent scammed computer" · "mom let scammer into computer" · "elderly parent tech support scam" ·
"dad gave scammer access to computer"

### Ad group 5: Refund scam → `/guides/refund-scam`

"refund scam" · "refunded too much scam" · "scammer refunded too much money" · "refund scam gift cards"

### Negative keywords (whole campaign)

download · login · log in · sign in · free trial · license · crack · price · pricing · jobs · careers ·
salary · how to scam · scam script · scambait · scambaiting · reddit meme · install · setup · for mac download

### Responsive search ads

Use these in every ad group, then add the two group-specific headlines. Google limits are 30
characters for headlines and 90 for descriptions; every line below has been counted.

**Headlines (shared)**

<!-- headlines -->
- Someone Accessed Your PC?
- Free 30-Second Remote Check
- Read-Only. Nothing Uploaded.
- What to Do in the First Hour
- Remote-Control App Still On?
- Plain-English Steps, Free
- No Account Needed to Start
- Open-Source Scanner
- Check Remote Desktop & Apps
- Deleted the Icon? Check Again
- Read the Scan Before You Run
- Works on Windows and Mac
<!-- /headlines -->

**Headlines (per group)**

<!-- group-headlines -->
- Let a Caller Into Your PC?
- Remove It Completely
- Check by Hand in 10 Minutes
- Helping a Parent After a Scam
- Refunded Too Much? It's a Scam
<!-- /group-headlines -->

**Descriptions**

<!-- descriptions -->
- A free, read-only check for remote-control apps, Remote Desktop and startup items.
- Disconnect, call your bank, change passwords, then check what was left behind.
- The scanner is a plain text file you can read first. It changes nothing.
- Free step-by-step guide plus a 30-second scan. Nobody from us will ever call you.
- Check a parent's PC from your phone: they run the scan and send you the report.
- Deleting the icon can leave the service running. Here's how to find and remove it.
<!-- /descriptions -->

Pin "Someone Accessed Your PC?" (or the group headline) to position 1 only if click-through rate
is low after the first week; otherwise let Google rotate.

### Sitelinks

| Text (25 max) | Description lines | URL |
|---------------|-------------------|-----|
| First-Hour Checklist | Bank, passwords, then the PC · Seven steps in order | `/guides/someone-accessed-my-computer` |
| Help a Parent | For the family member · Check their PC from your phone | `/guides/help-a-parent` |
| Close a Scam Pop-Up | Ten seconds on Windows · And on a Mac | `/guides/tech-support-scam-signs` |
| Run the Free Scan | Windows, Mac and Linux · Read-only, 30 seconds | `/#scan` |

### Callouts (25 max)

Free · Read-Only · Nothing Uploaded · Open Source · No Account Needed · Plain English

---

## Reddit ads (optional, $30 test)

Reddit lets you target communities. Target r/techsupport, r/sysadmin, r/MSP, r/computerrepair and
r/AgingParents; **not** r/Scams (people there are often in crisis and moderators dislike ads).

| Audience | Headline | Image |
|----------|----------|-------|
| IT and repair | A remote-access check you can run at intake. Read-only, open source, 30 seconds. | `images/ads/ad-shop-1200x628.png` |
| Helpers | Parent let a "support" caller in? They run a free 30-second check; you read the result on your phone. | `images/ads/ad-helper-1200x628.png` |
| Power users | Paste netstat, ss or lsof. Get plain English. Runs in your browser, nothing uploaded. | `images/ads/ad-readable-1200x628.png` |

## Meta ads (optional, helper audience only)

Images: `images/ads/ad-helper-*.png` (feed 1080 × 1080, Stories and Reels 1080 × 1920) and
`images/ads/ad-shop-*.png`.

**Primary text:** When a parent lets a "support" caller into their computer, you're the one they
call. PacketCheck is a free, read-only 30-second check they can run alone. They send you the report;
you read it on your phone. Nothing is uploaded, and nobody from PacketCheck will ever call them.

**Headline:** Check a parent's PC from your phone · **Button:** Learn more → `/guides/help-a-parent`

## What to measure

Import these PostHog events into Google Ads and Microsoft Ads as conversions (or track them with
UTM tags and compare in PostHog): `scanner_downloaded`, `command_copied`, `paste_checked`, sign-up,
purchase. Judge ad groups on purchases, not clicks.
