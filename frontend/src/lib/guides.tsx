// Plain-language guides for the searches people make right after a remote-access scam.
// Each guide stands on its own: every step works without PacketCheck.
import Link from "next/link";
import type { ReactNode } from "react";
import { ScrollBox } from "@/components/ScrollBox";

export type Guide = {
  slug: string;
  title: string;
  short: string;
  description: string;
  updated: string;
  body: ReactNode;
};

const Cmd = ({ children, name }: { children: string; name?: string }) => <ScrollBox name={name}>{children}</ScrollBox>;

const ScanNote = () => (
  <div data-ui className="pc-guide__cta">
    <strong>Want this checked for you?</strong>
    <p>
      The free PacketCheck scan reads all of the above in about 30 seconds and explains it in your
      browser. It changes nothing and uploads nothing, and the script is plain text you can read first.
    </p>
    <Link href="/#scan" className="pc-btn">Run the free scan</Link>
  </div>
);

const CORE: Guide[] = [
  {
    slug: "someone-accessed-my-computer",
    title: "Someone accessed my computer remotely. What do I do?",
    short: "The first hour after a remote-access scam",
    description:
      "Let a caller or a pop-up into your computer? What to do in the first hour, in order: disconnect, call your bank, change passwords, remove the remote-control app, check what was left and report it.",
    updated: "22 December 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          These calls and pop-ups are convincing, and they happen to careful people. If you gave
          someone remote access, follow these steps in order. You do not need to buy anything.
        </p>

        <h2>1. Disconnect from the internet</h2>
        <p>
          Turn off Wi-Fi or unplug the network cable. Remote-control apps need the internet, so this
          cuts the caller off straight away. Leave it off until you reach step 5.
        </p>

        <h2>2. Call your bank</h2>
        <p>
          Use the number on the back of your card, not one the caller gave you. Tell them someone had
          access to your computer and ask them to watch for transfers. Do this first if you logged into
          online banking while they were connected, if they showed you a &quot;refund&quot; that looked too
          big, or if you paid with gift cards, crypto or a money transfer app.
        </p>

        <h2>3. Change your passwords from another device</h2>
        <p>
          Use your phone or a computer you trust, not the one they were on. Start with your email,
          because it can reset everything else. Then banking, then any account that shares a password.
          Turn on two-step sign-in where it is offered.
        </p>

        <h2>4. Remove the remote-control app</h2>
        <p>Scammers usually install a legitimate remote-control program. Common ones:</p>
        <ul>
          <li>AnyDesk, TeamViewer, UltraViewer, ScreenConnect (ConnectWise), RustDesk</li>
          <li>LogMeIn, GoTo Resolve, Supremo, AeroAdmin, HopToDesk, Splashtop</li>
          <li>Microsoft Quick Assist (built into Windows; only a concern if it is open now)</li>
        </ul>
        <p>
          <b>Windows:</b> Settings → Apps → Installed apps. Uninstall anything you did not choose
          yourself. <b>Mac:</b> open the Applications folder and drag it to the Bin, then check
          System Settings → Privacy &amp; Security → Accessibility and Screen &amp; System Audio
          Recording, and remove it from both lists.
        </p>

        <h2>5. Check what was left behind</h2>
        <p>
          Deleting the app you saw does not always remove the parts that start it again. Look for:
        </p>
        <ul>
          <li>
            <b>Services</b> (Windows): press Windows + R, type <code>services.msc</code>, and look for
            the names above. If one is still there after uninstalling, ask someone you trust to help
            remove it.
          </li>
          <li>
            <b>Startup items:</b> Task Manager → Startup apps on Windows; System Settings → General →
            Login Items on a Mac. Disable anything you do not recognise.
          </li>
          <li>
            <b>New user accounts:</b> Settings → Accounts → Other users on Windows; System Settings →
            Users &amp; Groups on a Mac. Scammers sometimes add one named &quot;support&quot; or &quot;admin&quot;.
          </li>
          <li>
            <b>Remote Desktop:</b> Settings → System → Remote Desktop on Windows; System Settings →
            General → Sharing on a Mac (Screen Sharing, Remote Login, Remote Management). Turn off
            anything you do not use.
          </li>
        </ul>
        <ScanNote />

        <h2>6. Run a full antivirus scan</h2>
        <p>
          On Windows: Windows Security → Virus &amp; threat protection → Scan options → Microsoft
          Defender Offline scan. The computer restarts and scans before Windows loads. A second opinion
          from a free scanner such as Malwarebytes does no harm.
        </p>

        <h2>7. Report it</h2>
        <ul>
          <li>United States: <a href="https://reportfraud.ftc.gov">reportfraud.ftc.gov</a> and the FBI at <a href="https://www.ic3.gov">ic3.gov</a></li>
          <li>Canada: your local police and the <a href="https://antifraudcentre-centreantifraude.ca/report-signalez-eng.htm">Canadian Anti-Fraud Centre</a> (1-888-495-8501)</li>
          <li>United Kingdom: <a href="https://www.reportfraud.police.uk">Report Fraud</a>, which replaced Action Fraud. In Scotland, call the police on 101.</li>
          <li>If they claimed to be Microsoft: <a href="https://www.microsoft.com/reportascam">microsoft.com/reportascam</a></li>
        </ul>

        <h2>If they call back</h2>
        <p>
          Hang up. A common second step is a &quot;refund recovery&quot; call, from the same people, offering
          to get your money back for a fee. No real company calls you to fix your computer or return
          money from a scam.
        </p>

        <h2>When to start fresh</h2>
        <p>
          If you find programs you cannot remove, the antivirus finds something, or you just cannot
          relax, back up your photos and documents and reset the computer: Settings → System →
          Recovery → Reset this PC on Windows. A local repair shop can do it for you; take it in rather
          than letting anyone connect remotely.
        </p>
      </>
    ),
  },
  {
    slug: "check-remote-access",
    title: "How to check if someone is remotely accessing your computer",
    short: "Check by hand on Windows and Mac",
    description:
      "Step-by-step checks for live remote access on Windows and macOS: remote-control apps, Remote Desktop, open connections, startup items and admin accounts, with the commands to run.",
    updated: "30 October 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          A remote connection has to show up somewhere: as a program, a setting, a network connection
          or something that starts with the computer. These checks take about ten minutes by hand.
        </p>

        <h2>Signs worth checking for</h2>
        <ul>
          <li>The pointer moves or windows open by themselves.</li>
          <li>A remote-control app you did not install, or one a caller asked you to install.</li>
          <li>A new user account you did not create.</li>
          <li>Your camera light comes on when you are not using it.</li>
        </ul>
        <p>
          A slow computer or a busy fan on its own is rarely a sign of remote access. Updates and
          browser tabs cause that far more often.
        </p>

        <h2>On Windows</h2>
        <p><b>1. Remote-control apps.</b> Settings → Apps → Installed apps. Look for AnyDesk, TeamViewer,
          UltraViewer, ScreenConnect, RustDesk, LogMeIn, Supremo, AeroAdmin or Splashtop.</p>
        <p><b>2. Their services.</b> Press Windows + R, type <code>services.msc</code>. Sort by name and look
          for the same names. A service set to start automatically keeps the door open even after the
          app&apos;s icon is gone.</p>
        <p><b>3. Remote Desktop.</b> Settings → System → Remote Desktop. If it is on and you do not use it,
          turn it off.</p>
        <p><b>4. Live connections.</b> Open PowerShell (Start → type PowerShell) and run:</p>
        <Cmd>netstat -ano</Cmd>
        <p>
          Lines marked <code>ESTABLISHED</code> are live connections. To see which program owns one,
          take the number in the last column (the PID) and run:
        </p>
        <Cmd>tasklist /FI &quot;PID eq 1234&quot;</Cmd>
        <p>
          Our <Link href="/guides/read-netstat">guide to reading netstat</Link> explains which lines are normal.
        </p>
        <p><b>5. Startup items.</b> Task Manager (Ctrl + Shift + Esc) → Startup apps. Anything you do not
          recognise, especially with a path in <code>AppData\Local\Temp</code> or <code>Downloads</code>,
          is worth a search.</p>
        <p><b>6. Admin accounts.</b> In PowerShell:</p>
        <Cmd>net localgroup administrators</Cmd>

        <h2>On a Mac</h2>
        <p><b>1. Sharing.</b> System Settings → General → Sharing. Screen Sharing, Remote Login and Remote
          Management should be off unless you use them.</p>
        <p><b>2. Permissions.</b> System Settings → Privacy &amp; Security → Accessibility, and Screen &amp;
          System Audio Recording. A remote-control app needs both to see and drive your screen. Remove
          anything you do not recognise.</p>
        <p><b>3. Login items.</b> System Settings → General → Login Items. Check both lists.</p>
        <p><b>4. Live connections.</b> In Terminal:</p>
        <Cmd>lsof -i -n -P | grep ESTABLISHED</Cmd>
        <p><b>5. Admin accounts.</b> System Settings → Users &amp; Groups.</p>

        <ScanNote />

        <h2>If you find something</h2>
        <p>
          Disconnect from the internet, then follow <Link href="/guides/someone-accessed-my-computer">what
          to do in the first hour</Link>: call your bank, change passwords from another device, remove
          the app and report it.
        </p>
      </>
    ),
  },
  {
    slug: "read-netstat",
    title: "How to read netstat output: what is normal and what is not",
    short: "netstat, ss and lsof explained",
    description:
      "What each column of netstat -ano means, which listening ports are normal on Windows, which ones point to remote access, and how to find the program behind a connection.",
    updated: "30 October 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          <code>netstat</code> lists every network connection your computer has open. Most of the lines
          are ordinary. Here is how to tell which ones are not.
        </p>

        <h2>The columns</h2>
        <Cmd name="Example of netstat output">{`  Proto  Local Address        Foreign Address      State        PID
  TCP    0.0.0.0:3389         0.0.0.0:0            LISTENING    1260
  TCP    192.168.1.24:49702   52.112.94.40:443     ESTABLISHED  9104`}</Cmd>
        <ul>
          <li><b>Local Address:</b> your computer and the port it is using.</li>
          <li><b>Foreign Address:</b> the other end. <code>0.0.0.0:0</code> means nobody yet.</li>
          <li><b>State:</b> <code>LISTENING</code> is a door waiting for someone to connect;
            <code> ESTABLISHED</code> is a live conversation.</li>
          <li><b>PID:</b> the program&apos;s process number. Find its name with
            <code> tasklist /FI &quot;PID eq 9104&quot;</code>, or run <code>netstat -anob</code> as
            administrator to see names directly.</li>
        </ul>

        <h2>Lines you can ignore</h2>
        <ul>
          <li>Anything to <code>127.0.0.1</code> or <code>[::1]</code>: programs on your computer
            talking to each other.</li>
          <li><code>LISTENING</code> on 135, 139, 445, 5040 and 49664 to 49670: standard Windows.</li>
          <li><code>ESTABLISHED</code> to port 443 or 80 from your browser, Teams, OneDrive, Dropbox,
            Steam or other apps you use: ordinary encrypted web traffic.</li>
        </ul>

        <h2>Lines worth a look</h2>
        <dl className="pc-docs__list">
          <div><dt><code>LISTENING</code> on 3389</dt><dd>Remote Desktop is on. Turn it off if you do not use it.</dd></div>
          <div><dt><code>LISTENING</code> on 5900</dt><dd>A VNC server is waiting for connections.</dd></div>
          <div><dt><code>LISTENING</code> on 7070 or 6568</dt><dd>AnyDesk accepts direct connections.</dd></div>
          <div><dt><code>LISTENING</code> on 5938</dt><dd>TeamViewer.</dd></div>
          <div><dt><code>LISTENING</code> on 5985, 5986, 22 or 23</dt><dd>WinRM, SSH or Telnet: remote command lines. Rare on home computers.</dd></div>
          <div><dt>Any connection to port 4444, 1604, 5552 or 6667</dt><dd>Ports used by well-known backdoors and remote-access trojans. Treat as serious.</dd></div>
          <div><dt><code>powershell</code>, <code>cmd</code>, <code>rundll32</code>, <code>mshta</code> with an internet connection</dt><dd>Built-in Windows tools rarely need to talk to the internet. Attackers use them because they look harmless.</dd></div>
          <div><dt>Any program running from <code>Temp</code>, <code>Downloads</code> or <code>Users\Public</code></dt><dd>Real software installs to Program Files. Programs in these folders that use the network deserve a search.</dd></div>
        </dl>

        <h2>On Mac and Linux</h2>
        <p>The same ideas apply. These commands show listening ports and live connections with program names.
          Our free scanner needs no password.</p>
        <Cmd name="Commands for macOS and Linux">{`lsof -i -n -P          # macOS and Linux
ss -tunap               # Linux (run with sudo to see every program)
netstat -an             # macOS, without program names`}</Cmd>

        <div data-ui className="pc-guide__cta">
          <strong>Paste it instead of reading it</strong>
          <p>
            The free checker on the home page reads <code>netstat -ano</code>, <code>netstat -an</code>,
            <code> ss -tunap</code> and <code>lsof -i -n -P</code> output and applies these rules for you,
            in your browser. Nothing is uploaded.
          </p>
          <Link href="/#check" className="pc-btn">Open the checker</Link>
        </div>
      </>
    ),
  },
];

// Removal guides for the remote-control apps that turn up most in scam reports.
type Tool = {
  slug: string;
  name: string;
  title: string;
  short: string;
  description: string;
  intro: ReactNode;
  record?: ReactNode;
  windows: ReactNode[];
  leftovers?: ReactNode;
  mac?: ReactNode;
};

const Work = () => (
  <p>
    <b>Work or school computer?</b> If an IT department looks after it, ask them before removing
    anything. The app may be theirs.
  </p>
);

function toolGuide(t: Tool): Guide {
  return {
    slug: t.slug,
    title: t.title,
    short: t.short,
    description: t.description,
    updated: "30 October 2026",
    body: (
      <>
        <div className="pc-guide__lead">{t.intro}</div>

        <h2>First, if they may still be connected</h2>
        <p>
          Turn off Wi-Fi or unplug the network cable. {t.name} cannot work without the internet, so this
          ends the session straight away. If you logged into your bank or shared card details while they
          were connected, call your bank now on the number on your card, then come back.
        </p>

        {t.record && (
          <>
            <h2>Before you remove it: note when they connected</h2>
            {t.record}
          </>
        )}

        <h2>Remove {t.name} on Windows</h2>
        <ol>
          {t.windows.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        <Work />

        {t.leftovers && (
          <>
            <h2>Remove what it leaves behind</h2>
            {t.leftovers}
          </>
        )}

        {t.mac && (
          <>
            <h2>On a Mac</h2>
            {t.mac}
          </>
        )}

        <ScanNote />

        <h2>After it is gone</h2>
        <ul>
          <li>
            Scammers often install two tools in case you find one. Check for the others:{" "}
            <Link href="/guides/check-remote-access">how to check by hand</Link>.
          </li>
          <li>Change your email password from your phone, then banking, then everything else.</li>
          <li>
            Follow the rest of <Link href="/guides/someone-accessed-my-computer">the first-hour
            checklist</Link>, including reporting it.
          </li>
        </ul>
      </>
    ),
  };
}

const MAC_PERMS = (name: string) => (
  <>
    <p>
      Quit {name}, then drag it from the Applications folder to the Bin. Open System Settings →
      Privacy &amp; Security and remove {name} from <b>Accessibility</b> and <b>Screen &amp; System
      Audio Recording</b>. Those two permissions are what let it see and drive your screen.
    </p>
    <p>
      Then check System Settings → General → <b>Login Items</b>, and in Finder use Go → Go to Folder
      to look in <code>/Library/LaunchAgents</code> and <code>/Library/LaunchDaemons</code> for files
      with {name}’s name in them. Move any you find to the Bin.
    </p>
  </>
);

const TOOLS: Guide[] = [
  toolGuide({
    slug: "remove-anydesk",
    name: "AnyDesk",
    title: "How to remove AnyDesk completely after a scam call",
    short: "AnyDesk: remove it and what it leaves",
    description:
      "Remove AnyDesk from Windows or Mac after a scam call: the background service, the leftover settings folders, and the file that can show when someone connected.",
    intro: (
      <>
        <p>
          AnyDesk is a real remote-control app that IT teams use every day, which is why antivirus
          usually says nothing about it. A scam caller asks you to download it, read out the number it
          shows, and click Accept.
        </p>
        <p>
          If you only opened it, it stops when you close it. If the caller clicked <b>Install</b> or set
          a password for <b>unattended access</b>, it starts with Windows and lets them back in without
          you clicking anything. The steps below cover both.
        </p>
      </>
    ),
    record: (
      <p>
        AnyDesk keeps a file called <code>connection_trace.txt</code>. Paste{" "}
        <code>%ProgramData%\AnyDesk</code> into File Explorer’s address bar and press Enter (if it is not
        there, try <code>%AppData%\AnyDesk</code>). Open the file in Notepad: lines marked{" "}
        <code>Incoming</code> show the date, time and the other computer’s AnyDesk ID. Take a photo of it
        for your bank or police report.
      </p>
    ),
    windows: [
      <>Close AnyDesk, including its icon near the clock if there is one.</>,
      <>
        Settings → Apps → Installed apps. Find AnyDesk, click the three dots, then <b>Uninstall</b>.
      </>,
      <>
        If AnyDesk is not in the list, it was never installed: open your <b>Downloads</b> folder and
        delete <code>AnyDesk.exe</code>.
      </>,
      <>
        Press Windows + R, type <code>services.msc</code> and press Enter. Check that{" "}
        <b>AnyDesk Service</b> is gone. If it is still listed after uninstalling, restart and check again.
      </>,
    ],
    leftovers: (
      <p>
        Uninstalling can leave AnyDesk’s settings behind, including the unattended-access password. Paste
        each of these into File Explorer’s address bar and delete the folder if it is still there:{" "}
        <code>%ProgramData%\AnyDesk</code> and <code>%AppData%\AnyDesk</code>.
      </p>
    ),
    mac: MAC_PERMS("AnyDesk"),
  }),

  toolGuide({
    slug: "remove-teamviewer",
    name: "TeamViewer",
    title: "How to remove TeamViewer after a scam call",
    short: "TeamViewer and QuickSupport",
    description:
      "Remove TeamViewer or TeamViewer QuickSupport after a scam call, see when they connected, and make sure the computer is no longer linked to someone else's account.",
    intro: (
      <>
        <p>
          TeamViewer is the best-known remote-control app. Scam callers use two versions: <b>QuickSupport</b>,
          which runs without installing, and the full app, where they may switch on <b>Grant easy
          access</b> to link your computer to their account so they can return without a code.
        </p>
        <p>Uninstalling the full app and its settings removes that link.</p>
      </>
    ),
    record: (
      <p>
        The full app keeps a list of incoming sessions. Open File Explorer and go to{" "}
        <code>C:\Program Files\TeamViewer</code> (or <code>C:\Program Files (x86)\TeamViewer</code>), then
        open <code>Connections_incoming.txt</code> in Notepad. Each line shows the other side’s TeamViewer
        ID and when the session started and ended. Take a photo of it for your report.
      </p>
    ),
    windows: [
      <>Close TeamViewer, including its icon near the clock.</>,
      <>
        Settings → Apps → Installed apps. Find TeamViewer and choose <b>Uninstall</b>. When the uninstaller
        asks, tick <b>Remove settings</b>.
      </>,
      <>
        Open your <b>Downloads</b> folder and delete any file starting with <code>TeamViewer</code>, such
        as <code>TeamViewerQS.exe</code>. QuickSupport never appears in Installed apps.
      </>,
      <>
        Press Windows + R, type <code>services.msc</code> and check that no <b>TeamViewer</b> service is
        left.
      </>,
    ],
    leftovers: (
      <p>
        If you did not tick Remove settings, paste <code>%AppData%\TeamViewer</code> into File Explorer’s
        address bar and delete the folder, and delete the TeamViewer folder in Program Files if it is still
        there.
      </p>
    ),
    mac: MAC_PERMS("TeamViewer"),
  }),

  toolGuide({
    slug: "remove-ultraviewer",
    name: "UltraViewer",
    title: "How to remove UltraViewer after a scam call",
    short: "UltraViewer on Windows",
    description:
      "UltraViewer is a free Windows remote-control app that turns up in many tech support scams. How to remove it, its background service, and anything set to start with Windows.",
    intro: (
      <p>
        UltraViewer is a free remote-control app for Windows. It turns up in many tech support scams
        because it is small, free and quick to set up: the caller asks you to read out the <b>ID</b> and{" "}
        <b>password</b> it shows. Once installed, it can start with Windows and keep a fixed password, so
        the caller can come back without asking.
      </p>
    ),
    windows: [
      <>Close UltraViewer, including its icon near the clock.</>,
      <>
        Settings → Apps → Installed apps. Find UltraViewer and choose <b>Uninstall</b>.
      </>,
      <>
        Press Windows + R, type <code>services.msc</code> and look for a service with{" "}
        <b>UltraViewer</b> in its name. If it is still there after uninstalling, restart and check again.
      </>,
      <>
        Open Task Manager (Ctrl + Shift + Esc) → <b>Startup apps</b> and disable anything named UltraViewer.
      </>,
      <>Delete the installer from your Downloads folder.</>,
    ],
    leftovers: (
      <p>
        Check that <code>C:\Program Files (x86)\UltraViewer</code> is gone. If the folder is still there
        after a restart, delete it.
      </p>
    ),
  }),

  toolGuide({
    slug: "remove-screenconnect",
    name: "ScreenConnect",
    title: "How to remove ScreenConnect (ConnectWise) after a scam",
    short: "ScreenConnect, often sent as an “invoice”",
    description:
      "ScreenConnect Client often arrives disguised as an invoice, refund form or support tool. How to find it, remove every copy and check nothing else was installed.",
    intro: (
      <>
        <p>
          ConnectWise ScreenConnect is used by many IT companies. Scammers run their own ScreenConnect
          server and send you its installer, often disguised as an invoice, a refund form, a statement or a
          “support tool”.
        </p>
        <p>
          Once installed it starts with Windows and needs no code and no click from you, so they can
          connect whenever the computer is on. That makes it one of the most important to find.
        </p>
      </>
    ),
    windows: [
      <>
        Settings → Apps → Installed apps. Look for <b>ScreenConnect Client (</b> followed by a long code of
        letters and numbers. The code identifies the server it reports to. Uninstall it.
      </>,
      <>If there is more than one, uninstall each one.</>,
      <>
        Press Windows + R, type <code>services.msc</code> and check no <b>ScreenConnect Client</b> service is
        left.
      </>,
      <>
        Delete the file that installed it from your Downloads folder and your email attachments. Look for
        recent <code>.exe</code> or <code>.msi</code> files you did not expect.
      </>,
    ],
    leftovers: (
      <p>
        Check <code>C:\Program Files (x86)</code> for a folder starting with <code>ScreenConnect
        Client</code> and delete it if it is still there after a restart.
      </p>
    ),
    mac: MAC_PERMS("ScreenConnect"),
  }),
];

const MORE: Guide[] = [
  {
    slug: "tech-support-scam-signs",
    title: "Is it a tech support scam? The signs, and how to close the pop-up",
    short: "Spot the call or the pop-up",
    description:
      "The signs of a tech support scam call or pop-up, how to close a pop-up that will not go away, and what to do if you already called the number.",
    updated: "30 October 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          Real companies do not phone you about a problem on your computer, and real error messages do not
          include a phone number. If either happens, it is almost certainly a scam.
        </p>

        <h2>Signs it is a scam</h2>
        <ul>
          <li>A call you did not expect from “Microsoft”, “Apple”, “Windows support”, Amazon, your internet
            provider or your bank, saying your computer has a problem.</li>
          <li>A pop-up or full-screen page with a phone number, an alarm or a voice, telling you not to
            turn the computer off.</li>
          <li>They ask you to install a remote-control app (AnyDesk, TeamViewer, UltraViewer, ScreenConnect)
            or to open Quick Assist.</li>
          <li>They talk about a refund, a renewal you did not order, or money sent to you by mistake.</li>
          <li>They want payment by gift card, cryptocurrency, wire transfer or a payment app.</li>
          <li>They tell you to keep it secret from your bank or family, or to stay on the line.</li>
        </ul>

        <h2>How to close a scam pop-up</h2>
        <p>The pop-up is usually just a web page made to look frightening. It cannot hurt the computer on its own.</p>
        <p><b>Windows:</b> press Ctrl + Shift + Esc to open Task Manager, select your browser and click{" "}
          <b>End task</b>. When you open the browser again, do not restore the old tabs.</p>
        <p><b>Mac:</b> press Command + Option + Esc, select your browser and click <b>Force Quit</b>. Hold
          Shift when you reopen the browser so it does not reopen the same page.</p>
        <p>If nothing works, hold the power button until the computer turns off, then start it again.</p>
        <p>
          If you only saw the pop-up and did not call or let anyone in, closing it is usually enough.
        </p>

        <h2>If you already called or let them in</h2>
        <p>
          Do not blame yourself; these calls are made by professionals. Follow{" "}
          <Link href="/guides/someone-accessed-my-computer">what to do in the first hour</Link>.
        </p>
        <ScanNote />
      </>
    ),
  },
  {
    slug: "quick-assist-scam",
    title: "Someone asked me to open Quick Assist. Was I scammed?",
    short: "Quick Assist: what a caller can and can’t do",
    description:
      "Quick Assist is built into Windows. What a caller could do while it was open, why it cannot reconnect on its own, and what to check afterwards.",
    updated: "30 October 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          Quick Assist is Microsoft’s own remote-help app, built into Windows. In 2024 Microsoft warned that
          criminals were phoning people while posing as IT support and asking them to open it. If a
          caller you did not know asked you to, treat it as a scam.
        </p>

        <h2>What Quick Assist itself can and cannot do</h2>
        <ul>
          <li>It only connects when you enter the security code the other person gives you and approve the
            screen sharing.</li>
          <li>When the window is closed, the session is over. Quick Assist cannot reconnect without a new
            code from you.</li>
          <li>While it was open, the caller could see your screen and, if you allowed control, use your
            computer as if they were sitting at it.</li>
        </ul>

        <h2>What they may have done while connected</h2>
        <p>
          The risk is not Quick Assist; it is what it was used for. Callers commonly install a second
          remote-control app so they can return without you, open your online banking, add a user account,
          or download something that starts with Windows.
        </p>

        <h2>What to do</h2>
        <ol>
          <li>If Quick Assist is open now, close it.</li>
          <li>If they saw your banking or card details, call your bank on the number on your card.</li>
          <li>
            Check for anything they installed:{" "}
            <Link href="/guides/check-remote-access">how to check by hand</Link>, or run the free scan below.
          </li>
          <li>
            If you never use Quick Assist, you can remove it: Settings → Apps → Installed apps → Quick
            Assist → Uninstall.
          </li>
        </ol>
        <ScanNote />
      </>
    ),
  },
  {
    slug: "refund-scam",
    title: "The refund scam: “we refunded too much, please send it back”",
    short: "The refund scam, step by step",
    description:
      "How the refund scam works, why the extra money on your screen is not real, and what to do if you have already sent gift cards, crypto or a transfer.",
    updated: "22 December 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          This is one of the most common remote-access scams, and the most expensive. It works because the
          money on your screen looks real. It is not.
        </p>

        <h2>How it goes</h2>
        <ol>
          <li>An email or call says you have been charged a few hundred dollars for a renewal you did not
            order: antivirus, Geek Squad, Amazon, PayPal.</li>
          <li>You call to cancel. They offer a refund, and ask to connect to your computer to process it.</li>
          <li>They ask you to log into your bank “to receive the refund”. Sometimes the screen goes dark or
            they ask you to look away.</li>
          <li>Your balance now shows far more than the refund. They say they typed an extra zero by mistake
            and beg you to send the difference back, often by gift card, cryptocurrency or wire transfer.</li>
        </ol>
        <p>
          <b>What really happened:</b> they moved your own money between your accounts (for example from
          savings to checking), or edited the bank page on your screen so it shows a number that does not
          exist. No money was sent to you.
        </p>

        <h2>If you are on the call now</h2>
        <p>Hang up. Turn off the internet. Do not send anything.</p>

        <h2>If you already sent money</h2>
        <ul>
          <li><b>Bank transfer or card:</b> call your bank now, on the number on your card. Ask about a recall
            or fraud claim.</li>
          <li><b>Gift cards:</b> contact the company that issued the card straight away, with the card numbers
            and receipt. Some can freeze unspent balances.</li>
          <li><b>Cryptocurrency or money transfer app:</b> contact the app or exchange and report it.</li>
          <li>Report it to <a href="https://reportfraud.ftc.gov">reportfraud.ftc.gov</a> (US), the{" "}
            <a href="https://antifraudcentre-centreantifraude.ca/report-signalez-eng.htm">Canadian Anti-Fraud Centre</a> (Canada)
            or <a href="https://www.reportfraud.police.uk">Report Fraud</a> (UK; in Scotland, call the police on 101).</li>
        </ul>
        <p>
          Then follow <Link href="/guides/someone-accessed-my-computer">the first-hour checklist</Link> to
          remove the remote-control app they used.
        </p>
        <ScanNote />

        <h2>Watch for the second call</h2>
        <p>
          A few weeks later, someone may call offering to recover your money for a fee. It is the same
          people. Hang up.
        </p>
      </>
    ),
  },
  {
    slug: "help-a-parent",
    title: "How to help a parent after a tech support scam",
    short: "For the family member who gets the call",
    description:
      "Your mom, dad or grandparent let a scammer into their computer. What to tell them right now, how to check their computer from where you are, and how to stop it happening again.",
    updated: "22 December 2026",
    body: (
      <>
        <p className="pc-guide__lead">
          You got the call. They are upset, possibly embarrassed, and may still have the scammer on the other
          line. Here is what to do, in order, most of it from your phone.
        </p>

        <h2>1. Right now, on the phone with them</h2>
        <ul>
          <li>Tell them it is not their fault. Shame stops people reporting it and makes the next call
            easier for the scammer.</li>
          <li>Ask them to turn off Wi-Fi on the computer, or unplug the router.</li>
          <li>Ask whether they paid anything, logged into their bank, or bought gift cards.</li>
        </ul>

        <h2>2. The money</h2>
        <p>
          If they paid or logged into banking, call their bank together, using the number on their card.
          Banks act faster when the account holder is on the line. For gift cards, see{" "}
          <Link href="/guides/refund-scam">what to do after sending gift cards</Link>.
        </p>

        <h2>3. Their email password</h2>
        <p>
          Help them change it from their phone, not the computer. Email can reset every other account, so it
          comes first. Turn on two-step sign-in while you are there.
        </p>

        <h2>4. Check the computer, from where you are</h2>
        <p>
          Send them the link <b>packetcheck.net</b> and ask them to follow the steps for their computer. The
          scan takes about 30 seconds, changes nothing, and saves a file called{" "}
          <code>packetcheck-report.txt</code> on the Windows Desktop (or in the home folder on a Mac). If an
          older report is still open, the new one gets a number, for example{" "}
          <code>packetcheck-report-2.txt</code>. Use the newest. Ask them to email or message you that file,
          then paste it into the free checker on your own phone.
        </p>
        <p>
          Or check by hand together with <Link href="/guides/check-remote-access">this guide</Link>. If you
          find a remote-control app, the removal guides cover{" "}
          <Link href="/guides/remove-anydesk">AnyDesk</Link>,{" "}
          <Link href="/guides/remove-teamviewer">TeamViewer</Link>,{" "}
          <Link href="/guides/remove-ultraviewer">UltraViewer</Link> and{" "}
          <Link href="/guides/remove-screenconnect">ScreenConnect</Link>.
        </p>
        <ScanNote />

        <h2>5. Make the next call fail</h2>
        <ul>
          <li><b>One rule:</b> “If anyone calls about the computer or your money, hang up and call me.”
            Write it on a note by the computer.</li>
          <li>Agree on a family code word for any call that claims to be you or a relative in trouble.</li>
          <li>Show them how to close a scam pop-up (<Link href="/guides/tech-support-scam-signs">it takes
            ten seconds</Link>).</li>
          <li>Expect a “refund recovery” call in a few weeks. It is the same people.</li>
        </ul>

        <h2>6. Report it</h2>
        <p>
          In the US, <a href="https://reportfraud.ftc.gov">reportfraud.ftc.gov</a> and{" "}
          <a href="https://www.ic3.gov">ic3.gov</a>; the AARP Fraud Watch Network helpline (877-908-3360)
          talks people through what happened. In Canada, the local police and the{" "}
          <a href="https://antifraudcentre-centreantifraude.ca/report-signalez-eng.htm">Canadian Anti-Fraud Centre</a>
          {" "}(1-888-495-8501). In the UK, <a href="https://www.reportfraud.police.uk">Report Fraud</a>, which
          replaced Action Fraud; in Scotland, call the police on 101.
        </p>
      </>
    ),
  },
];

// Order on the guides page: first-hour help, then spotting scams, then tool removal, then by-hand checks.
const ORDER = [
  "someone-accessed-my-computer",
  "help-a-parent",
  "tech-support-scam-signs",
  "refund-scam",
  "quick-assist-scam",
  "remove-anydesk",
  "remove-teamviewer",
  "remove-ultraviewer",
  "remove-screenconnect",
  "check-remote-access",
  "read-netstat",
];

const ALL = [...CORE, ...TOOLS, ...MORE];
export const GUIDES: Guide[] = ORDER.map((slug) => ALL.find((g) => g.slug === slug)!);


export function getGuide(slug: string) {
  return GUIDES.find((g) => g.slug === slug);
}
