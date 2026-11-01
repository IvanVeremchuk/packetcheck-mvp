# Helpful replies for Reddit and forums

Use these as a starting point, never paste them unchanged. Always answer the person's actual
question first. Mention PacketCheck in at most 1 of every 10 replies, only where the community's
rules allow it, and always say you made it. Read each subreddit's rules and sidebar first.

Where the questions are: r/Scams, r/techsupport, r/computers, r/cybersecurity_help,
r/WindowsHelp, r/antivirus, Microsoft Community, Quora, AARP online community, Tom's Hardware.

Search terms that find fresh questions: "anydesk scammer", "let someone remote into my
computer", "scammer had access", "teamviewer scam", "fake microsoft support".

---

## A. "A scammer had remote access to my computer. What do I do?" (no link)

> Sorry this happened. These calls are very convincing, and they target careful people.
>
> In this order:
>
> 1. **Disconnect from the internet** (Wi-Fi off or unplug the cable) until you've finished.
> 2. **Call your bank** on the number on the back of your card if you logged into banking, or
>    if they asked for any payment, gift cards or a "refund". Ask them to watch for transfers.
> 3. **From your phone or another device, change your email password first,** then banking,
>    then anything that uses the same password. Turn on two-step sign-in.
> 4. **Remove what they installed.** Settings → Apps → look for AnyDesk, TeamViewer,
>    ScreenConnect, UltraViewer, RustDesk, LogMeIn, Supremo. Uninstall them. Then press
>    Windows + R, type `services.msc`, and check nothing with those names is still there.
> 5. **Check for a new user account:** Settings → Accounts → Other users.
> 6. **Run Microsoft Defender Offline** (Windows Security → Virus & threat protection → Scan
>    options), or Malwarebytes free.
> 7. **Report it:** reportfraud.ftc.gov in the US, Action Fraud in the UK, or your country's
>    equivalent.
>
> If you'd like help reading what's on the computer, post the output of `netstat -ano` from a
> Command Prompt here (blank out your own public IP) and people can tell you what's normal.

## B. Same question, where tool mentions are allowed

Add after step 5:

> Disclosure: I made a free tool for exactly this check, PacketCheck (packetcheck.net). It's a
> read-only script that lists remote-control apps, Remote Desktop settings, startup items and
> live connections, then explains them in your browser. The script is plain text and open
> source, so you or someone you trust can read it first. You don't need it; the steps above
> work by hand.

## C. "Is this netstat output normal?" (power users)

> Most of it is. Quick way to read it:
>
> - Lines to `127.0.0.1` or `[::1]` are programs on your PC talking to each other. Ignore.
> - `LISTENING` on 135, 139, 445, 5040, 49664 to 49670 is normal Windows.
> - `LISTENING` on **3389** means Remote Desktop is on. On **5900** VNC. On **7070** AnyDesk,
>   **5938** TeamViewer. Worth asking why.
> - `ESTABLISHED` lines to remote port 443 are mostly browsers and apps. To find which program
>   owns one, take the PID in the last column and run `tasklist /FI "PID eq 1234"`.
> - A connection from `powershell.exe`, `rundll32.exe` or `mshta.exe` to the internet is unusual.
>
> [Optional, where allowed:] I also wrote a free in-browser parser for this, packetcheck.net
> (I made it; nothing is uploaded).

## D. "My parent let a scammer in. How do I check their PC from here?"

> The easiest way without remote access of your own:
>
> 1. Have them disconnect from the internet and call their bank first.
> 2. On a call, have them open PowerShell (Start → type PowerShell) and run
>    `netstat -ano > $HOME\Desktop\net.txt`, then email you the file from their phone or
>    another device. You'll see every connection and listener.
> 3. Have them check Settings → Apps for remote-control apps and uninstall any they didn't
>    choose.
>
> [Where allowed:] Disclosure, I built PacketCheck for this situation. They run one read-only
> script and it copies a plain-text report they can paste into a text to you; you can read it on
> packetcheck.net from your phone.

---

## E. "I deleted AnyDesk. Am I safe now?" (no link, or link the guide where allowed)

> Deleting the desktop icon doesn't remove AnyDesk. A few checks on Windows:
>
> 1. Settings → Apps → Installed apps: if AnyDesk is listed, uninstall it.
> 2. Windows + R → `services.msc`: "AnyDesk Service" should be gone. Restart and check again if not.
> 3. Paste `%ProgramData%\AnyDesk` and then `%AppData%\AnyDesk` into File Explorer's address bar.
>    Before deleting them, open `connection_trace.txt` if it's there: lines marked "Incoming"
>    show when someone connected, which is useful for your bank or a police report.
> 4. If AnyDesk was never installed (you only ran it), delete `AnyDesk.exe` from Downloads.
>
> Then check for a second remote tool; scammers often install two.

## F. "They said they refunded too much and I need to send it back"

> Stop there; that's the refund scam. No money was sent to you. They either moved your own money
> between your accounts (savings to checking is common) or edited the bank page on your screen.
>
> - Don't send anything. Hang up if they're still on the line, and turn off the internet.
> - Call your bank on the number on your card and tell them exactly what happened.
> - If you already bought gift cards, call the company that issued them right away with the card
>   numbers and receipt; some can freeze unspent balances.
> - Report it at reportfraud.ftc.gov (US) or Action Fraud (UK).
> - Then remove the remote-control app they used and change your email password from your phone.
>
> Expect a "we can recover your money for a fee" call later. Same people.

## G. "A pop-up says my computer is blocked and to call Microsoft"

> It's a web page made to look like a system warning; Microsoft's error messages never include a
> phone number. Close it: Ctrl + Shift + Esc → select your browser → End task. When you reopen
> the browser, don't restore the old tabs. On a Mac: Command + Option + Esc → Force Quit.
>
> If you didn't call the number or let anyone connect, that's usually all you need to do. If
> you did call and they connected, follow the steps for remote access (disconnect, bank, email
> password from your phone, remove the app).

## H. "I opened an invoice attachment and something installed"

> Check Settings → Apps → Installed apps for anything installed today, especially
> "ScreenConnect Client" followed by a long code, or AnyDesk, Atera, or similar. Those are
> legitimate remote-control tools that some fake invoices install, and once installed they can
> connect without asking you.
>
> Uninstall it, check `services.msc` for the same name, delete the attachment, and change your
> email password from another device (the invoice may have come from a compromised contact).
> If it's a work computer, tell IT now; they'd much rather hear it today.

## I. "Someone asked me to open Quick Assist"

> Quick Assist is Microsoft's own app, but criminals posing as IT support use it too (Microsoft
> warned about this in 2024). It can't reconnect without a new code from you, so once it's closed
> that session is over.
>
> What matters is what happened while it was open: check Installed apps for any remote-control
> app (AnyDesk, ScreenConnect and so on), check Settings → Accounts → Other users for a new
> account, and change passwords for anything they saw you sign into.

## J. "Should I wipe my whole computer?"

> Not necessarily. If you've removed the remote-control app, its service is gone, nothing odd
> starts with Windows, there's no new user account, and a Defender Offline scan is clean, most
> people are fine.
>
> Reset it (Settings → System → Recovery → Reset this PC, after backing up photos and documents)
> if you find something you can't remove, if antivirus finds anything, or if you simply can't
> relax using it. A local repair shop can do it in person. Don't let anyone do it remotely.
