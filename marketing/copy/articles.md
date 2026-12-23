# Two long-form articles

Drafts. Each stands on its own and links to PacketCheck once. Publish on your own name, and put
the canonical link on whichever copy goes up first so search engines don't treat the others as
duplicates.

---

## Article 1: for developers (dev.to, Hashnode, your blog; link it from Show HN)

**Title:** I built a security scanner people can read before they run it

**Subtitle:** What I learned designing for users who were just tricked into running a stranger's program

People who need PacketCheck most have just been through a remote-access scam. Someone phoned
them, said they were from Microsoft or their bank, and talked them into installing AnyDesk,
TeamViewer or ScreenConnect. Then, often, the same person talked them into logging into their bank.

When I started building a tool to answer "is anyone still on my computer?", the hard part wasn't
the detection. It was this: **my first instruction to the user would be "download and run this
program", which is exactly what the scammer said.**

So the design started from trust, not features.

### 1. The scanner is a text file

The Windows scanner is a single PowerShell script of about 200 lines; macOS and Linux get a shell
script of about 150. No installer, no compiled binary, no dependencies. The first lines say,
in plain English, what it does and doesn't do:

```
PacketCheck quick scan for Windows.
Read-only: it looks, it changes nothing, and it sends nothing anywhere.
```

Anyone can open it in Notepad before running it, or ask someone they trust to. For a technical
audience, the whole thing is on GitHub.

### 2. Read-only, and it says so

The scan lists six things: listening ports and live connections, Remote Desktop and active
sessions, remote-control services and programs, startup items, administrator accounts, and
antivirus status. It writes a report to the Desktop and copies it to the clipboard. It doesn't
kill processes, remove apps or change settings, even when it finds something. Removal is the
user's decision, with a guide.

That restraint costs something: a "fix it" button would feel more helpful. But a tool that can
change things is a tool that can be blamed for breaking things, and a tool that removes software
is one scammers would be glad to imitate.

### 3. The analysis runs in the browser

The free checker parses the report (or raw `netstat -ano`, `ss -tunap` or `lsof -i -n -P`
output) client-side. Nothing is uploaded unless the user explicitly asks for an AI explanation;
then the report goes to the AI model with local chatter removed, and public IP addresses are
looked up on AbuseIPDB. The report is not saved. The answer stays in the server's memory for about
10 minutes, in case the connection drops.

The rules are deliberately boring: known remote-control tool names, ports associated with RDP,
VNC and well-known remote-access trojans, built-in Windows tools (PowerShell, rundll32, mshta)
holding internet connections, programs running from Temp or Downloads. Each finding has a
severity ("High", "Check", "Low" or "Info"), one sentence on what it means, and what to click.

### 4. Never overclaim

A clean result means "nothing found in this snapshot". It does not mean "safe", and the product
says so. No "military-grade", no "detects all malware", no red flashing banners. The audience has
just been frightened by a fake warning; the last thing they need is a real one that looks the same.

### 5. A promise in the footer

Every page says: nobody from PacketCheck will ever call you. Scammers borrow the names of any tool
that becomes known. The line protects users, and it will protect the name.

### What I'd like feedback on

- Rules: which remote-control tools or persistence tricks am I missing?
- The PowerShell: anything that would trip SmartScreen or Defender more than it needs to?
- How would you make "run this script" feel safe to a frightened non-technical user?

The code: github.com/IvanVeremchuk/packetcheck-mvp · The tool: packetcheck.net

---

## Article 2: for the family helper (LinkedIn article, Medium, a caregiving newsletter)

**Title:** My parent let a scammer into their computer. Here's what I did in the first hour.

**Subtitle:** A calm checklist for the person who gets the phone call

*Write this in the first person only if it's true for you. Otherwise use the version in
`/guides/help-a-parent` and keep it in the second person.*

The call usually comes in the evening. A parent, upset, says a man from "Microsoft" called about
errors on their computer, and they let him connect. Maybe he showed them a refund. Maybe they read
him a code from a gift card.

Here is what helps, in order.

**Start with "it's not your fault."** These calls come from trained teams working from scripts.
Tech support fraud was the most reported scam against older Americans in 2023, according to the
FBI. Shame is what stops people reporting it, and what makes the second call work.

**Cut the connection.** Ask them to turn off the Wi-Fi or unplug the router. Remote-control apps
need the internet.

**The money, together.** If they logged into banking or paid anything, call the bank with them on
the line, using the number on their card. For gift cards, call the company that issued them
straight away with the card numbers and receipt.

**Their email password, from a phone.** Email resets everything else. Change it from their phone
or yours, not from the computer that was accessed, and turn on two-step sign-in.

**Check the computer.** The remote-control app is usually a legitimate one (AnyDesk, TeamViewer,
UltraViewer, ScreenConnect), which is why antivirus says nothing. Deleting its icon often leaves
its background service running. Check Installed apps, then the services list, then what starts
with the computer, then for any new user account.

If you live far away, this is the hard part. I built a free tool for it: they run a 30-second,
read-only scan, it saves a small text report, and they send it to you. You read it on your phone
and know what to remove. (It's called PacketCheck. Nobody from it will ever call your parent;
that's a promise on every page.)

**Report it.** reportfraud.ftc.gov and ic3.gov in the US; Action Fraud in the UK. Even when no
money was lost.

**Make the next call fail.** One rule, on a note by the computer: "If anyone calls about the
computer or your money, hang up and call me." And expect a "we can recover your money for a fee"
call in a few weeks. It's the same people.

The full checklist, free: packetcheck.net/guides/help-a-parent
