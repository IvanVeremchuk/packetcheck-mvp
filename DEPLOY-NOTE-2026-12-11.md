# Deploy note, Dec 11 2026 (task 23)

## Deploy command (Ivan runs it; nothing was pushed or deployed)
The site deploys from GitHub: Vercel builds the frontend when a commit is pushed (frontend/CONFIG.md, "push a commit").
The backend (Render) was not touched, so no backend deploy is needed.

    cd ~/Projects/packetcheck-mvp && git push

## What changed
1. Scan scripts (`frontend/public/scan/packetcheck-scan.sh` for Mac and Linux, `packetcheck-scan.ps1` for Windows):
   after saving the log they copy it to the clipboard (pbcopy / wl-copy / xclip / Set-Clipboard; skipped quietly if missing),
   open the file (open / xdg-open / Start-Process), and print "Log copied. Paste it on packetcheck.net".
   Still read-only. Opt-outs for the Mac/Linux script: PACKETCHECK_NOCLIP=1, PACKETCHECK_NOOPEN=1.
2. Website fields start empty with "Paste your log here". The example log is only behind a button called
   "Example log (not your computer)" and says EXAMPLE LOG when shown. The sample report picture is labelled "Example, not your computer".
   The server-log box in /app also lost its fake placeholder line.
3. AI second opinion: the home page button sent people to /app where the same button had to be clicked again.
   Now the home page click carries the report over and /app runs the check once by itself (loading text "Asking the AI...").
   A guard stops a second request.

## Check it in 1 minute after deploy
1. Open packetcheck.net in a private window: the "Paste it in" box is empty and shows "Paste your log here". No red results.
2. Click "Example log (not your computer)": it fills and is labelled EXAMPLE LOG. Click Clear: empty again.
3. Run on your Mac: `curl -fsSL https://packetcheck.net/scan/packetcheck-scan.sh | sh`. The file opens, and the last lines say
   "Log copied. Paste it on packetcheck.net". Paste into the box with Cmd+V.
4. Signed in, with the log pasted, click "Get the AI second opinion" once: one button, one click, one answer. (Uses 1 check.)
5. Not tested on a real Windows PC (no PowerShell here).
