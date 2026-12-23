// PacketCheck rule engine. Runs entirely in the browser: the pasted text never
// leaves the page unless the user asks for the paid AI second opinion.
//
// Reads the PacketCheck scanner report, or raw output from
// `netstat -ano` (Windows), `netstat -an` (macOS), `netstat -tunap` / `ss -tunap`
// (Linux) and `lsof -i -n -P`.

export type Severity = "high" | "medium" | "low" | "info";
export type Verdict = "clear" | "review" | "alert" | "empty";
export type SourceFormat =
  | "packetcheck"
  | "windows-netstat"
  | "macos-netstat"
  | "linux-netstat"
  | "ss"
  | "lsof"
  | "unknown";

export type Socket = {
  kind: "listen" | "conn";
  localAddr: string;
  localPort: number;
  remoteAddr?: string;
  remotePort?: number;
  state?: string;
  /** The state is a word we do not know, for example from a Windows in another language. */
  unsure?: boolean;
  pid?: string;
  process?: string;
  path?: string;
};

export type Finding = {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  action: string;
  evidence: string[];
};

export type ScanResult = {
  format: SourceFormat;
  os?: string;
  sockets: Socket[];
  listening: number;
  connections: number;
  publicRemotes: string[];
  findings: Finding[];
  verdict: Verdict;
  gaps: Gap[];
  /** In the words of our scanner: the steps that gave no data. */
  unchecked?: string;
};

/** What a report does not show. With a gap, "nothing found" never means "all clear" (see verdict.ts). */
export type Gap =
  | "unreadable" // there is text, but no connection or open port in it
  | "no-listen" // no open ports: made without -a, or only a part was pasted
  | "no-conns" // no live connections
  | "cut" // our scanner's first or last lines are missing
  | "unchecked" // our scanner says that some of its steps gave no data
  | "part-list" // our scanner did not get the whole list of connections from the system
  | "lines" // some lines look like connections but could not be read
  | "port-names" // an open port has a name we do not know instead of a number
  | "own-only" // lsof without sudo, or our old scanner: connections of the system and of other users are missing
  | "some-names" // our scanner could not name every program: does not change the verdict, only its text
  | "no-programs"; // no program names: does not change the verdict, only its text

// Ports a remote-control tool or remote-access trojan typically listens on.
const LISTEN_PORTS: Record<number, { name: string; severity: Severity; note: string }> = {
  3389: { name: "Remote Desktop (RDP)", severity: "medium", note: "Windows Remote Desktop is accepting connections." },
  5900: { name: "VNC screen sharing", severity: "high", note: "A VNC server is waiting for someone to view and control the screen." },
  5901: { name: "VNC screen sharing", severity: "high", note: "A VNC server is waiting for someone to view and control the screen." },
  5902: { name: "VNC screen sharing", severity: "high", note: "A VNC server is waiting for someone to view and control the screen." },
  5800: { name: "VNC over the web", severity: "high", note: "A web VNC viewer is open." },
  5938: { name: "TeamViewer", severity: "medium", note: "TeamViewer is accepting direct connections." },
  7070: { name: "AnyDesk", severity: "medium", note: "AnyDesk is accepting direct connections." },
  6568: { name: "AnyDesk", severity: "medium", note: "AnyDesk is accepting direct connections." },
  21118: { name: "RustDesk", severity: "medium", note: "RustDesk is accepting direct connections." },
  8040: { name: "ScreenConnect", severity: "medium", note: "ConnectWise ScreenConnect is listening." },
  8041: { name: "ScreenConnect", severity: "medium", note: "ConnectWise ScreenConnect is listening." },
  5650: { name: "Remote Utilities (RMS)", severity: "high", note: "Remote Utilities is listening. It is often installed by scammers." },
  5405: { name: "NetSupport", severity: "high", note: "NetSupport is listening. Fake-update scams install it as a remote-access trojan." },
  4899: { name: "Radmin", severity: "high", note: "Radmin remote control is listening." },
  5985: { name: "Windows Remote Management", severity: "medium", note: "WinRM lets someone run commands remotely." },
  5986: { name: "Windows Remote Management", severity: "medium", note: "WinRM lets someone run commands remotely." },
  22: { name: "SSH remote login", severity: "medium", note: "Remote login over SSH is on." },
  23: { name: "Telnet", severity: "high", note: "Telnet is an old, unencrypted remote shell. Nothing on a home computer should offer it." },
  4444: { name: "a common backdoor port", severity: "high", note: "Port 4444 is the default for Metasploit and many backdoors." },
  1337: { name: "a common backdoor port", severity: "high", note: "Port 1337 is a favourite of hand-made backdoors." },
  31337: { name: "a common backdoor port", severity: "high", note: "Port 31337 is a classic backdoor port." },
  12345: { name: "a common backdoor port", severity: "high", note: "Port 12345 was used by NetBus and still by copycats." },
  1604: { name: "a known trojan port", severity: "high", note: "Port 1604 is used by the DarkComet trojan." },
  5552: { name: "a known trojan port", severity: "high", note: "Port 5552 is used by the njRAT trojan." },
  4782: { name: "a known trojan port", severity: "high", note: "Port 4782 is used by the Quasar trojan." },
  2404: { name: "a known trojan port", severity: "high", note: "Port 2404 is used by the Remcos trojan." },
};

for (let port = 5903; port <= 5909; port++) LISTEN_PORTS[port] = LISTEN_PORTS[5900];

const LOGIN_NAMES = ["Remote Desktop (RDP)", "VNC screen sharing", "SSH remote login", "Telnet"];

/** What a port on this computer is for. Remote Desktop can be set to another port. */
const portInfo = (port: number, rdpPort?: number) => LISTEN_PORTS[rdpPort && port === rdpPort ? 3389 : port];
const isLogin = (port: number, rdpPort?: number) => LOGIN_NAMES.includes(portInfo(port, rdpPort)?.name);

// Without -n, netstat, ss and lsof show the names from /etc/services. These are the ones the rules need.
const PORT_NAMES: Record<string, number> = {
  ssh: 22, telnet: 23, "ms-wbt-server": 3389, rfb: 5900, vnc: 5900, "vnc-server": 5900, wsman: 5985, wsmans: 5986,
  "radmin-port": 4899, krb524: 4444, "nv-video": 4444, ircd: 6667, "ircs-u": 6697,
  http: 80, https: 443, domain: 53, sunrpc: 111, epmap: 135, "netbios-ssn": 139, "microsoft-ds": 445, ipp: 631,
};

// Remote ports that mean "talking to a backdoor controller or IRC botnet".
const BAD_REMOTE_PORTS: Record<number, string> = {
  4444: "Metasploit / generic backdoor",
  1337: "hand-made backdoor",
  31337: "classic backdoor",
  6666: "IRC botnet",
  6667: "IRC botnet",
  6697: "IRC botnet",
  1604: "DarkComet trojan",
  5552: "njRAT trojan",
  4782: "Quasar trojan",
  2404: "Remcos trojan",
  6606: "AsyncRAT trojan",
  7707: "AsyncRAT trojan",
  8808: "AsyncRAT trojan",
  3460: "Orcus trojan",
};

// Remote ports of the relay servers that remote-control apps keep open while running.
const RELAY_PORTS: Record<number, string> = {
  5938: "TeamViewer",
  7070: "AnyDesk",
  6568: "AnyDesk",
  21115: "RustDesk",
  21116: "RustDesk",
  21117: "RustDesk",
  8041: "ScreenConnect",
  5405: "NetSupport",
  5650: "Remote Utilities",
};

type ToolInfo = { name: string; severity: Severity; kind: "remote" | "rat" | "tunnel" | "shell" };
const TOOLS: Array<[RegExp, ToolInfo]> = [
  // lsof shows only the first 9 letters of a program name.
  [/teamviewe/i, { name: "TeamViewer", severity: "medium", kind: "remote" }],
  [/anydesk/i, { name: "AnyDesk", severity: "medium", kind: "remote" }],
  [/rustdesk/i, { name: "RustDesk", severity: "medium", kind: "remote" }],
  [/screencon|connectwi/i, { name: "ConnectWise ScreenConnect", severity: "medium", kind: "remote" }],
  [/splashtop/i, { name: "Splashtop", severity: "medium", kind: "remote" }],
  [/logmein|gotoassis|goto ?resolve/i, { name: "LogMeIn / GoTo", severity: "medium", kind: "remote" }],
  [/ammyy/i, { name: "Ammyy Admin", severity: "high", kind: "remote" }],
  [/winvnc|tvnserver|vncserver|x11vnc|ultravnc|tightvnc|realvnc|\bvnc/i, { name: "VNC", severity: "high", kind: "remote" }],
  [/netsupport|client32\.exe/i, { name: "NetSupport", severity: "high", kind: "remote" }],
  [/rutserv|rfusclient|remote utilities/i, { name: "Remote Utilities", severity: "high", kind: "remote" }],
  [/atera/i, { name: "Atera", severity: "medium", kind: "remote" }],
  [/meshagent|mesh agent/i, { name: "MeshCentral agent", severity: "high", kind: "remote" }],
  [/simplehel/i, { name: "SimpleHelp", severity: "medium", kind: "remote" }],
  [/supremo/i, { name: "Supremo", severity: "medium", kind: "remote" }],
  [/remotepc/i, { name: "RemotePC", severity: "medium", kind: "remote" }],
  [/zoho ?assist/i, { name: "Zoho Assist", severity: "medium", kind: "remote" }],
  [/dwagent|dwservice/i, { name: "DWService", severity: "medium", kind: "remote" }],
  [/radmin/i, { name: "Radmin", severity: "high", kind: "remote" }],
  [/action1/i, { name: "Action1", severity: "medium", kind: "remote" }],
  [/kaseya|tacticalrmm|ninjarmm|pulseway|syncro|itarian/i, { name: "IT management agent", severity: "low", kind: "remote" }],
  [/remoting_|chrome remote desktop|chrome-remote-desktop/i, { name: "Chrome Remote Desktop", severity: "medium", kind: "remote" }],
  [/beyondtru|bomgar/i, { name: "BeyondTrust", severity: "low", kind: "remote" }],
  [/nomachine|nxserver/i, { name: "NoMachine", severity: "medium", kind: "remote" }],
  [/ultraviewer|ultraviewer_service/i, { name: "UltraViewer", severity: "high", kind: "remote" }],
  [/hoptodesk/i, { name: "HopToDesk", severity: "medium", kind: "remote" }],
  [/aeroadmin/i, { name: "AeroAdmin", severity: "high", kind: "remote" }],
  [/\btodesk/i, { name: "ToDesk", severity: "medium", kind: "remote" }], // not Autodesk
  [/iperius/i, { name: "Iperius Remote", severity: "medium", kind: "remote" }],
  [/getscreen/i, { name: "Getscreen.me", severity: "medium", kind: "remote" }],
  [/quickassist/i, { name: "Microsoft Quick Assist", severity: "medium", kind: "remote" }],
  [/quasar|asyncrat|njrat|remcos|darkcomet|nanocore|dcrat|xworm|warzone|netwire|meterpret|sliver|havoc/i, { name: "a known remote-access trojan", severity: "high", kind: "rat" }],
  [/^cloudflar$/, { name: "a network tunnel", severity: "high", kind: "tunnel" }],
  [/ngrok|cloudflared|chisel|frpc|frps/i, { name: "a network tunnel", severity: "high", kind: "tunnel" }],
  [/\b(nc|ncat|netcat|socat|plink)(\.exe)?$/i, { name: "a raw network shell tool", severity: "high", kind: "shell" }],
];

const SSH_PROGRAM = /^(sshd?(-sess\w*)?|plink|putty)(\.exe)?$/i;

// What "launchctl print-disabled" calls the switches in System Settings. Old versions of macOS say "false" for not disabled.
const MAC_SHARING: Array<[RegExp, string]> = [
  [/com\.apple\.screensharing"? => (enabled|false)/, "Screen Sharing"],
  [/com\.openssh\.sshd"? => (enabled|false)/, "Remote Login"],
  [/com\.apple\.RemoteManagement"? => (enabled|false)/, "Remote Management"],
];

// Programs that use some of the ports above for normal work: then the finding is yellow, not red.
const DOCKER = /^(com\.docke[\w.]*|docker-pr\w*)(\.exe)?$/i;
const DEVELOPER = new RegExp(`${DOCKER.source}|^(node|java)(\\.exe)?$`, "i");
const IRC_CHAT = /^(hexchat|mirc|irssi|weechat\S*|konversat\w*|kvirc\S*)(\.exe)?$/i;
const MAC_SCREEN = /^(launchd|screensha\w*|ARDAgent)$/;

// Windows programs that should rarely hold a live connection to the internet.
const LOLBINS = /^(powershell|pwsh|cmd|rundll32|regsvr32|mshta|wscript|cscript|certutil|bitsadmin|msbuild|installutil|wmic)(\.exe)?$/i;
const ODD_PLACE = /\\appdata\\local\\temp\\|\\windows\\temp\\|\\users\\public\\|\\downloads\\|\\perflogs\\|\$recycle\.bin|^\/tmp\/|^\/var\/tmp\/|^\/dev\/shm\/|^\/private\/tmp\//i;
const ROAMING_EXE = /\\appdata\\roaming\\[^\\]+\.exe|\\programdata\\[^\\]+\.exe/i;
const ENCODED = /-e(nc(odedcommand)?)?\s+[A-Za-z0-9+/=]{20,}|frombase64string|downloadstring|iex\s*\(|invoke-expression|hidden/i;

export function isPrivate(addr?: string): boolean {
  if (!addr) return true;
  const a = addr.replace(/^::ffff:/i, "").replace(/%.*$/, "");
  if (a === "*" || a === "0.0.0.0" || a === "::" || a === "::1" || a === "[::]" || a === "") return true;
  if (/^127\./.test(a) || /^10\./.test(a) || /^192\.168\./.test(a) || /^169\.254\./.test(a)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(a)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a)) return true; // carrier-grade NAT
  if (/^f[cd][0-9a-f]{2}:/i.test(a) || /^fe80:/i.test(a)) return true;
  if (/\.(local|lan|home|internal|localdomain|fritz\.box|home\.arpa)$/i.test(a)) return true; // names, without -n
  return false;
}

/** A name without a dot, like OLGA-LAPTOP. Windows also shortens names from the internet to this, so it can be anywhere. */
const isBareName = (addr: string) => !/[.:]/.test(addr);

/** Without the parts that tools write in different ways: ::ffff: and the network card (%lo). */
const plain = (addr: string) => addr.replace(/^::ffff:/i, "").replace(/\]?%.*$/, "").toLowerCase();

function isLoopback(addr?: string): boolean {
  if (!addr) return false;
  const a = plain(addr);
  return /^127\./.test(a) || a === "::1" || a === "localhost";
}

/** Both ends on this computer: a loopback address, or the computer's own address on both sides. */
const isInside = ({ localAddr, remoteAddr = "" }: Pick<Socket, "localAddr" | "remoteAddr">) => {
  const a = plain(localAddr);
  // netstat on a Mac cuts long IPv6 addresses: then two that look the same can be two computers.
  const whole = !a.includes(":") || a.includes("::") || a.split(":").length === 8;
  return isLoopback(localAddr) || isLoopback(remoteAddr) || (whole && a === plain(remoteAddr));
};

/** Two public IPv6 addresses with the same first half are in the same network, for example at home. */
const sameNetwork = (a: string, b: string) => {
  const half = (addr: string) => addr.toLowerCase().split(":", 4);
  return half(a).length === 4 && !half(a).includes("") && half(a).join() === half(b).join();
};

/** Address and port. A name instead of a number that we do not know gives port 0 and the name. */
function splitHostPort(s: string): [string, number, string?] {
  const t = s.trim().replace(/^\[([^\]]*)\]/, (_, address) => address); // [::1]:22 and, in ss, [::1]%lo:22
  const m = t.match(/^(.*?)\]?[:.](\*|[\w-]+)$/);
  if (!m) return [t, 0];
  if (m[2] === "*") return [m[1], 0];
  if (/^\d+$/.test(m[2])) return [m[1], Number(m[2])];
  const port = PORT_NAMES[m[2].toLowerCase()];
  return port ? [m[1], port] : [m[1], 0, m[2]];
}

const ENDED =
  /^(TIME_WAIT|CLOSE_WAIT|CLOSED?|CLOSING|FIN_WAIT_?[12]?|LAST_ACK|SYN_REC\w*|SYN_RCVD|UNCONN|BOUND|DELETE_TCB|IDLE|WARTEND|SCHLIESSEN\w*|FIN_WARTEN\w*|LETZT\w*)$/;
const stateWord = (s: string) => s.toUpperCase().replace(/-/g, "_").replace(/[()]/g, "");

/**
 * What a line of netstat or ss is. The state word can be in the language of the computer, so an open port is known
 * by its empty other side (0.0.0.0:0, [::]:0 or *:*). A word we do not know counts as live and is marked unsure.
 */
function roleOf(state: string, remote: string, pid?: string): { kind: "listen" | "conn"; unsure?: boolean } | null {
  const word = stateWord(state);
  if (ENDED.test(word)) return null;
  if (/^(LISTEN|LISTENING|ABHÖREN)$/.test(word) || /[:.][0*]$/.test(remote)) return { kind: "listen" };
  if (/^(ESTAB|ESTABLISHED|HERGESTELLT|VERBUNDEN|SYN_?SENT)$/.test(word)) return { kind: "conn" };
  // Windows gives connections that have ended to process 0.
  return pid === "0" ? null : { kind: "conn", unsure: true };
}

/** A line that shows an address with a port, or starts like a connection, and is not UDP or an ended connection. */
function looksLikeSocket(line: string): boolean {
  // A table made by PowerShell has the ports in their own columns.
  if (/\d\.\d{1,3}\s+\d{1,5}\s+\S{1,60}\s+\d{1,5}\s/.test(line)) return true;
  if (/\budp|^(raw|icmp?6?|unconn)/i.test(line) || line.split(/\s+/).some((word) => ENDED.test(stateWord(word)))) return false;
  return /^(tcp|listen|conn|estab)/i.test(line) || /(\d{1,3}(\.\d{1,3}){3}|\]|::[0-9a-f:]{0,40}|\*)[:.](\d{1,5}|\*)(\s|->|$)/i.test(line);
}

// ---------------------------------------------------------------- parsing

type Extra = {
  rdpEnabled?: boolean;
  rdpNla?: boolean;
  assist?: boolean;
  sessions: string[];
  services: Array<{ name: string; state: string; start: string; path: string }>;
  procs: Array<{ name: string; pid: string; path: string }>;
  autoruns: Array<{ where: string; name: string; command: string }>;
  tasks: Array<{ name: string; command: string }>;
  admins: string[];
  avRealtime?: boolean;
  avExclusions: string[];
  sharing: string[];
  rdpPort?: number;
  complete?: boolean;
  elevated?: boolean;
  allConnections?: boolean;
  adminsUnknown?: boolean;
  unchecked?: string;
};

/** What parsing noticed about the text itself. */
type Notes = { unread: number; portNames: Set<string>; users: Set<string> };

function emptyExtra(): Extra {
  return { sessions: [], services: [], procs: [], autoruns: [], tasks: [], admins: [], avExclusions: [], sharing: [] };
}

/** Our scanner writes "?" when only an administrator can see the name. */
const programName = (name?: string) => (name === "?" ? undefined : name);

function parsePacketCheck(text: string, sockets: Socket[], extra: Extra, notes: Notes): string | undefined {
  let os: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    if (/\S\s+(LISTEN|CONN)\s+TCP\s/.test(raw)) notes.unread++; // two lines became one
    // Mail and chat programs turn the tabs into spaces.
    const f = raw.includes("\t") ? raw.split("\t") : raw.trim().split(/\s+/);
    const rest = (n: number) => f.slice(n).join(" ");
    const isPort = (n: number) => /^\d+$/.test(f[n] ?? "");
    switch (f[0]) {
      case "INFO":
        if (f[1] === "os") os = rest(2);
        if (f[1] === "seconds") extra.complete = true;
        if (f[1] === "admins") extra.adminsUnknown = f[2] === "unknown";
        if (f[1] === "unchecked") extra.unchecked = rest(2).slice(0, 300);
        if (f[1] === "connections") extra.allConnections = f[2] === "all";
        if (f[1] === "elevated") extra.elevated = f[2] === "1";
        break;
      case "LISTEN":
        if (!isPort(3)) { notes.unread++; break; }
        sockets.push({ kind: "listen", localAddr: f[2], localPort: Number(f[3]), pid: f[4], process: programName(f[5]), path: rest(6) });
        break;
      case "CONN": {
        if (!isPort(3) || !isPort(5)) { notes.unread++; break; }
        // On old Windows our scanner copies the state word of netstat, in the language of the computer.
        const role = f[6] ? roleOf(f[6], "", f[7]) : { unsure: undefined };
        if (!role) break;
        sockets.push({
          kind: "conn", localAddr: f[2], localPort: Number(f[3]), remoteAddr: f[4], remotePort: Number(f[5]),
          state: f[6], unsure: role.unsure, pid: f[7], process: programName(f[8]), path: rest(9),
        });
        break;
      }
      case "RDP":
        if (f[1] === "enabled") extra.rdpEnabled = f[2] === "1";
        if (f[1] === "port") extra.rdpPort = Number(f[2]) || undefined;
        if (f[1] === "nla") extra.rdpNla = f[2] === "1";
        break;
      case "ASSIST":
        extra.assist = f[2] === "1";
        break;
      case "SESSION":
        extra.sessions.push(f.slice(1).join(" "));
        break;
      case "SHARING":
        extra.sharing.push(f.slice(1).join(" "));
        break;
      case "SERVICE":
        extra.services.push({ name: f[1], state: f[2], start: f[3], path: rest(4) });
        break;
      case "PROC":
        extra.procs.push({ name: f[1], pid: f[2], path: rest(3) });
        break;
      case "AUTORUN":
        extra.autoruns.push({ where: f[1], name: f[2], command: rest(3) });
        break;
      case "TASK":
        extra.tasks.push({ name: f[1], command: rest(2) });
        break;
      case "ADMIN":
        extra.admins.push(f[1]);
        break;
      case "AV":
        if (f[1] === "defender_realtime") extra.avRealtime = f[2] === "1";
        if (f[1] === "exclusion") extra.avExclusions.push(rest(2));
        break;
      case "SSHKEYS":
        break;
      default:
        if (raw.trim() && !raw.startsWith("#")) notes.unread++;
    }
  }
  return os;
}

function parseRaw(text: string, sockets: Socket[], notes: Notes): SourceFormat {
  const lines = text.split(/\r?\n/);
  let format: SourceFormat = "unknown";
  let lastWin: Socket | null = null;
  const push = (socket: Socket, portName?: string) => {
    sockets.push(socket);
    if (socket.kind === "listen" && portName && !isLoopback(socket.localAddr)) notes.portNames.add(portName);
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // netstat -b prints the owner on the following line: [chrome.exe]
    const owner = line.match(/^\[(.+)\]$/);
    if (owner && lastWin) {
      lastWin.process = owner[1];
      continue;
    }

    const f = line.split(/\s+/);

    // Windows: TCP 0.0.0.0:3389 0.0.0.0:0 LISTENING 1234
    if (/^TCP$/i.test(f[0]) && f.length >= 4 && /:[\w-]+$/.test(f[1]) && /:(\*|[\w-]+)$/.test(f[2])) {
      format = "windows-netstat";
      const [la, lp, name] = splitHostPort(f[1]);
      const [ra, rp] = splitHostPort(f[2]);
      const state = f[3].toUpperCase();
      const pid = f.slice(3).find((word) => /^\d+$/.test(word));
      const role = roleOf(state, f[2], pid);
      const s: Socket =
        role?.kind === "listen"
          ? { kind: "listen", localAddr: la, localPort: lp, pid }
          : { kind: "conn", localAddr: la, localPort: lp, remoteAddr: ra, remotePort: rp, state, unsure: role?.unsure, pid };
      if (role) push(s, name);
      lastWin = s;
      continue;
    }
    if (/^UDP$/i.test(f[0])) { lastWin = null; continue; }

    // lsof: COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME (STATE)
    if (/^IPv[46]$/.test(f[4] ?? "") && /TCP/.test(line)) {
      format = "lsof";
      const name = f[8] ?? "";
      const stateM = line.match(/\((\w+)\)\s*$/);
      const state = stateM ? stateM[1] : "";
      notes.users.add(f[2]);
      if (state === "LISTEN") {
        const [la, lp, portName] = splitHostPort(name);
        push({ kind: "listen", localAddr: la, localPort: lp, pid: f[1], process: f[0] }, portName);
      } else if (name.includes("->") && (state === "ESTABLISHED" || state === "SYN_SENT")) {
        const [l, r] = name.split("->");
        const [la, lp] = splitHostPort(l);
        const [ra, rp] = splitHostPort(r);
        sockets.push({ kind: "conn", localAddr: la, localPort: lp, remoteAddr: ra, remotePort: rp, state, pid: f[1], process: f[0] });
      } else if (looksLikeSocket(line)) notes.unread++;
      continue;
    }

    // ss: [Netid] State Recv-Q Send-Q Local Peer [users:(("sshd",pid=1,fd=3))]
    if (/^(tcp|udp)?$/i.test(f[0]) || /^(LISTEN|ESTAB|SYN-SENT)$/.test(f[0])) {
      const off = /^(LISTEN|ESTAB|SYN-SENT|UNCONN|TIME-WAIT|CLOSE-WAIT)$/.test(f[0]) ? 0 : 1;
      const state = f[off];
      if (/^(LISTEN|ESTAB|SYN-SENT)$/.test(state) && f.length >= off + 5 && f[off + 3].includes(":") && f[off + 4].includes(":")) {
        if (off === 1 && !/^tcp$/i.test(f[0])) continue;
        format = "ss";
        const [la, lp, name] = splitHostPort(f[off + 3]);
        const [ra, rp] = splitHostPort(f[off + 4]);
        const u = line.match(/users:\(\("([^"]+)",pid=(\d+)/);
        if (state === "LISTEN") push({ kind: "listen", localAddr: la, localPort: lp, process: u?.[1], pid: u?.[2] }, name);
        else sockets.push({ kind: "conn", localAddr: la, localPort: lp, remoteAddr: ra, remotePort: rp, state, process: u?.[1], pid: u?.[2] });
        continue;
      }
    }

    // Linux netstat -tunap: tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN 900/sshd
    // macOS netstat -an:    tcp4 0 0 *.5900 *.* LISTEN
    if (/^tcp[46]{0,2}$/i.test(f[0]) && f.length >= 6) {
      const state = f[5].toUpperCase();
      const role = roleOf(state, f[4]);
      if (!role) continue;
      const mac = /\.([\w-]+|\*)$/.test(f[3]) && !/:[\w-]+$/.test(f[3]);
      format = mac ? "macos-netstat" : "linux-netstat";
      const [la, lp, name] = splitHostPort(f[3]);
      const [ra, rp] = splitHostPort(f[4]);
      const pp = (f[6] ?? "").match(/^(\d+)\/(.+)$/);
      if (role.kind === "listen") push({ kind: "listen", localAddr: la, localPort: lp, pid: pp?.[1], process: pp?.[2] }, name);
      else sockets.push({ kind: "conn", localAddr: la, localPort: lp, remoteAddr: ra, remotePort: rp, state, unsure: role.unsure, pid: pp?.[1], process: pp?.[2] });
      continue;
    }
    if (looksLikeSocket(line)) notes.unread++;
  }
  return format;
}

// ---------------------------------------------------------------- rules

function toolFor(...names: Array<string | undefined>): ToolInfo | null {
  const hay = names.filter(Boolean).join(" ");
  if (!hay) return null;
  for (const [re, info] of TOOLS) if (re.test(hay)) return info;
  return null;
}

function fmtSocket(s: Socket): string {
  const who = s.process ? `${s.process}${s.pid ? ` (pid ${s.pid})` : ""}` : s.pid ? `pid ${s.pid}` : "unknown program";
  if (s.kind === "listen") return `${who} listening on ${s.localAddr}:${s.localPort}`;
  return `${who} ${s.localAddr}:${s.localPort} → ${s.remoteAddr}:${s.remotePort}`;
}

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

// Windows PowerShell 5.1 saves UTF-8 with a byte-order mark.
// A file written with ">" in PowerShell is UTF-16: read as UTF-8, every second character is a zero.
const withoutZeros = (input: string) => input.replace(/\0/g, "").replace(/^[\uFEFF\uFFFD]+/, "");

export function analyze(input: string): ScanResult {
  const text = withoutZeros(input);
  const sockets: Socket[] = [];
  const extra = emptyExtra();
  let format: SourceFormat;
  let os: string | undefined;

  const notes: Notes = { unread: 0, portNames: new Set(), users: new Set() };
  // Also without its first line, when only a part was copied.
  if (/^#PACKETCHECK v\d|^(LISTEN|CONN)\s+TCP\s/m.test(text)) {
    format = "packetcheck";
    os = parsePacketCheck(text, sockets, extra, notes);
  } else {
    format = parseRaw(text, sockets, notes);
  }

  const findings = new Map<string, Finding>();
  const add = (f: Omit<Finding, "evidence">, evidence: string) => {
    const existing = findings.get(f.id);
    if (existing) {
      if (!existing.evidence.includes(evidence) && existing.evidence.length < 6) existing.evidence.push(evidence);
      // The worse one explains the finding: "on the internet" must not stay hidden behind "on your network".
      if (RANK[f.severity] < RANK[existing.severity]) Object.assign(existing, f);
      return;
    }
    findings.set(f.id, { ...f, evidence: [evidence] });
  };

  const listening = sockets.filter((s) => s.kind === "listen");
  const conns = sockets.filter((s) => s.kind === "conn");
  const listenPorts = new Set(listening.filter((s) => !isLoopback(s.localAddr)).map((s) => s.localPort));

  const macSharing = extra.sharing.flatMap((line) => MAC_SHARING.filter(([on]) => on.test(line)).map(([, name]) => [name, line]));
  const isOn = (name: string) => macSharing.some(([one]) => one === name);
  /** The switch in System Settings behind this port, when the Mac's own program answers there. Like Remote Desktop on Windows. */
  const macSwitch = (s: Socket) => {
    const screen = isOn("Screen Sharing") || !isOn("Remote Management") ? "Screen Sharing" : "Remote Management";
    if (s.localPort === 5900 && (s.process ? MAC_SCREEN.test(s.process) : format === "macos-netstat" || isOn(screen))) return screen;
    if (s.localPort === 22 && isOn("Remote Login") && (!s.process || /^(launchd|sshd)/.test(s.process))) return "Remote Login";
  };
  const switchedOn = (name: string, sure = true) => ({
    id: `sharing-${name}`,
    severity: "medium" as const,
    title: sure ? `${name} is switched on` : `${name} seems to be on`,
    detail:
      name === "Remote Login"
        ? "Someone who knows a password of this Mac can sign in from another computer and run commands."
        : "Someone with access can see and control the screen of this Mac from another computer.",
    action: `System Settings → General → Sharing → turn off ${name}, unless you use it.${
      sure ? "" : " If Screen Sharing and Remote Management are both off there, another program uses this port: our free scanner shows its name when it can."
    }`,
  });

  // Who is connected to a port of this computer from the internet, or from a place that a bare name does not show.
  const visitors = new Map<number, Socket>();
  for (const c of conns) {
    if (isInside(c) || isPrivate(c.remoteAddr) || sameNetwork(c.localAddr, c.remoteAddr!) || /^SYN/i.test(c.state ?? "")) continue;
    if (!visitors.has(c.localPort)) visitors.set(c.localPort, c);
  }
  const maybeEnded = "We do not know the word for its state, so the connection may already have ended.";

  // 1. Someone connected in right now over a remote-login port. Only the port on this side counts: port 3389 or 22 on
  // the other side is this computer connecting out.
  for (const c of conns) {
    if (!c.remoteAddr || isInside(c)) continue;
    const inboundPort = portInfo(c.localPort, extra.rdpPort);
    const outside = !isPrivate(c.remoteAddr) && !isBareName(c.remoteAddr) && !sameNetwork(c.localAddr, c.remoteAddr);
    const isName = !/^[\d.]+$|:/.test(c.remoteAddr);
    const who = isName ? "Another computer" : outside ? "An address on the internet" : "Another device on your local network";
    const seenOpen = listenPorts.has(c.localPort);
    if (!inboundPort) {
      if (!seenOpen || (!outside && !isBareName(c.remoteAddr)) || /^SYN/i.test(c.state ?? "")) continue;
      add(
        {
          id: `visitor-${c.localPort}`,
          severity: "medium",
          title: `Another computer is connected to port ${c.localPort} of this one`,
          detail: `${who} (${c.remoteAddr}) is connected to a port that is open on this computer. That is normal for games, file sharing or a server of your own. But someone who controls this computer can use an open port in the same way.`,
          action: c.process
            ? `If you do not know the program ${c.process}, disconnect from the internet and run a full antivirus scan.`
            : `${format === "packetcheck" ? "The report could not name the program." : "Our free scanner shows the name of the program when it can."} If you do not know what this is, disconnect from the internet and run a full antivirus scan.`,
        },
        fmtSocket(c),
      );
      continue;
    }
    const login = LOGIN_NAMES.includes(inboundPort.name);
    const name = macSwitch(c) ?? inboundPort.name;
    if (!login && seenOpen) continue; // rule 2 has it
    if (!seenOpen || c.unsure) {
      // No line says that this port is open (netstat -n, ss -tn, a part of a report), or the state is not clear.
      // Outgoing connections use high port numbers, so this is very likely someone coming in, but it is not proven.
      const outgoing = /^SYN[_-]?SENT$/i.test(c.state ?? "") || (c.remotePort! > 0 && c.remotePort! < 1024);
      if (outgoing && !login) continue;
      add(
        {
          id: `${login ? "inbound" : "on"}-${c.localPort}`,
          severity: outside && login && !outgoing ? "high" : "medium",
          title: `A connection uses this computer's port for ${name}`,
          detail: [
            `${who} (${c.remoteAddr}) is connected to port ${c.localPort} of this computer.`,
            outgoing
              ? "It could also be this computer connecting out: the report does not show the direction."
              : login
                ? "That is what it looks like when someone is signed in from there, or is trying to sign in."
                : "That is what it looks like when someone uses it from there.",
            seenOpen ? "" : "The report has no line that shows this port as open, so we do not know which program answers.",
            c.unsure ? maybeEnded : "",
          ].filter(Boolean).join(" "),
          action: outside
            ? "If this is not you or someone you trust, unplug from the internet or turn off Wi-Fi now, then change your passwords from a different device. Then run a full scan."
            : "Make sure you know which device that is. If not, disconnect and run a full scan.",
        },
        fmtSocket(c),
      );
    } else {
      add(
        {
          id: `inbound-${c.localPort}`,
          severity: outside ? "high" : "medium",
          title: `Someone is connected to this computer over ${name}`,
          detail: `${who} (${c.remoteAddr}) is logged in to this computer right now.`,
          action: outside
            ? "Unplug from the internet or turn off Wi-Fi now, then change your passwords from a different device."
            : "Make sure you know which device that is. If not, disconnect and turn the service off.",
        },
        fmtSocket(c),
      );
    }
  }

  // 1b. This computer connected to its own login port. Behind a tunnel, a login from outside looks like this. A report
  // can show both ends of one connection: the program that connects, and the service that answers.
  const inner = new Map<string, { from?: Socket; to?: Socket }>();
  for (const c of conns) {
    if (!isInside(c) || /^SYN/i.test(c.state ?? "")) continue;
    const from = isLogin(c.remotePort!, extra.rdpPort);
    if (!from && !isLogin(c.localPort, extra.rdpPort)) continue;
    const key = from ? `${c.remotePort} ${c.localPort}` : `${c.localPort} ${c.remotePort}`;
    inner.set(key, { ...inner.get(key), [from ? "from" : "to"]: c });
  }
  for (const [key, { from, to }] of inner) {
    const port = parseInt(key);
    const { name } = portInfo(port, extra.rdpPort);
    // A program that passes connections on. Over SSH itself, the SSH programs are the normal ones, and PuTTY can do Telnet.
    const passesOn = (program?: string) =>
      !!program && !(/^putty/i.test(program) && name === "Telnet") &&
      (/tunnel|shell/.test(toolFor(program)?.kind ?? "") || (SSH_PROGRAM.test(program) && name !== "SSH remote login"));
    // The tunnel itself answers on this port: the way from this computer to another one, not into this one.
    if (passesOn(to?.process || listening.find((s) => s.localPort === port && s.process)?.process)) continue;
    const shown = (to && macSwitch(to)) ?? name;
    const program = from?.process;
    const tunnel = passesOn(program);
    add(
      {
        id: `inside-${port}`,
        severity: tunnel ? "high" : "medium",
        title: tunnel ? `Someone may be using ${shown} through a tunnel` : `This computer is connected to itself over ${shown}`,
        detail: [
          `${program || "A program"} on this computer is connected to the computer's own port ${port}.`,
          tunnel
            ? `${program} can pass on a connection from another place, so someone may be signed in from there, or trying to sign in. The report does not show from where.`
            : "That is normal if you set it up yourself, for example for a virtual machine. But a tunnel looks the same: someone signs in from another place, and here it looks like a connection from inside.",
          (from ?? to)!.unsure ? maybeEnded : "",
        ].filter(Boolean).join(" "),
        action: tunnel
          ? `If you did not set this up, disconnect from the internet, stop ${program} and change your passwords from a different device.`
          : "If you do not know what this is, disconnect from the internet and run a full antivirus scan.",
      },
      fmtSocket((from ?? to)!),
    );
  }

  // 2. Open listening ports that belong to remote-access tools or backdoors.
  for (const s of listening) {
    if (isLoopback(s.localAddr)) continue;
    const known = portInfo(s.localPort, extra.rdpPort);
    if (!known) continue;
    const onMac = macSwitch(s);
    if (onMac) {
      add(switchedOn(onMac, !!s.process || isOn(onMac)), fmtSocket(s)); // netstat on a Mac names no program
      continue;
    }
    // A stranger on a login port is a finding of its own (rule 1).
    const visitor = LOGIN_NAMES.includes(known.name) ? undefined : visitors.get(s.localPort);
    const usual = known.name === "a common backdoor port" ? DEVELOPER : known.name === "VNC screen sharing" ? DOCKER : null;
    const developer = !visitor && !visitors.has(s.localPort) && !!usual?.test(s.process ?? "");
    const severity = developer ? "medium" : known.severity;
    if (visitor) {
      add(
        {
          id: `on-${s.localPort}`,
          severity,
          title: `Another computer is connected to ${known.name} (port ${s.localPort})`,
          detail: `${visitor.remoteAddr} ${visitor.unsure ? `has a connection to it. ${maybeEnded}` : "is connected to it right now."} ${isBareName(visitor.remoteAddr!) ? "The name alone does not show where that computer is." : "It is not in your own network."}`,
          action: "If this is not you or someone you trust, disconnect from the internet, note the program name and run a full antivirus scan.",
        },
        fmtSocket(visitor),
      );
    }
    add(
      {
        id: `listen-${known.name}`,
        severity,
        title: `${known.name[0].toUpperCase()}${known.name.slice(1)} is open (port ${s.localPort})`,
        detail: developer
          ? `${known.note} But ${s.process} is a tool for developers, and they use this port for normal work too.`
          : known.note,
        action: developer
          ? "If nobody writes software on this computer, find out who installed that program."
          : severity === "high"
            ? "If you did not set this up, find the program that owns it, uninstall it and run a full antivirus scan."
            : "If you do not use it, turn it off. If you do, make sure it has a strong password.",
      },
      fmtSocket(s),
    );
  }

  // 3. Outbound connections to backdoor ports, remote-control relays and odd programs.
  const publicRemotes = new Set<string>();
  for (const c of conns) {
    if (!c.remoteAddr || isInside(c)) continue;
    const bad = c.remotePort ? BAD_REMOTE_PORTS[c.remotePort] : undefined;
    if (isPrivate(c.remoteAddr)) {
      if (bad) {
        add(
          {
            id: `badport-${c.remotePort}`,
            severity: "medium",
            title: `Connection to port ${c.remotePort} on another device in your network`,
            detail: `This port is known from: ${bad}. A normal program or a device at home can use the same number, so this alone does not mean that something is wrong.`,
            action: `Look at the program name and at which device ${c.remoteAddr} is. If you do not recognise them, run a full antivirus scan on both.`,
          },
          fmtSocket(c),
        );
      }
      continue;
    }
    publicRemotes.add(c.remoteAddr);
    if (bad) {
      const chat = bad === "IRC botnet" && IRC_CHAT.test(c.process ?? "");
      add(
        {
          id: `badport-${c.remotePort}`,
          severity: chat ? "medium" : "high",
          title: chat ? `${c.process} is connected to an IRC chat server` : `Connection to port ${c.remotePort}, used by ${bad}`,
          detail: chat
            ? "That is normal if you use this chat program. Some backdoors take their orders over IRC too."
            : "Normal apps almost never use this port. A program on this computer may be taking orders from someone else.",
          action: chat ? "If you did not install this program yourself, uninstall it and run a full antivirus scan." : "Disconnect from the internet, note the program name, then remove it and run a full antivirus scan.",
        },
        fmtSocket(c),
      );
    }
    const relay = c.remotePort ? RELAY_PORTS[c.remotePort] : undefined;
    if (relay) {
      add(
        {
          id: `relay-${relay}`,
          severity: "medium",
          title: `${relay} is online and reachable right now`,
          detail: `${relay} keeps a line open to its servers so someone with your ID can connect. That is fine if you use it, risky if a "support agent" installed it.`,
          action: `If you did not install ${relay} yourself, quit it and uninstall it. Check its connection history.`,
        },
        fmtSocket(c),
      );
    }
    const name = c.process ?? "";
    if (LOLBINS.test(name.split(/[\\/]/).pop() ?? "")) {
      add(
        {
          id: `lolbin-${name.toLowerCase()}`,
          severity: /powershell|pwsh|cmd/i.test(name) ? "medium" : "high",
          title: `${name} is talking to the internet`,
          detail: "This built-in Windows program rarely needs a live connection. Malware uses it to download and run code without leaving a file.",
          action: "If no script of yours is running, restart the computer and scan again. If it comes back, get help.",
        },
        fmtSocket(c),
      );
    }
    if (c.path && ODD_PLACE.test(c.path)) {
      add(
        {
          id: `oddplace-${c.path.toLowerCase()}`,
          severity: "high",
          title: `A program running from a temporary folder is online`,
          detail: "Installed software lives in Program Files or Applications. A program running from Temp, Downloads or Public that talks to the internet is a classic sign of a dropper.",
          action: "Note the path, end the process, delete the file and run a full antivirus scan.",
        },
        fmtSocket(c),
      );
    }
  }

  // 4. Remote-control software running or installed (by process or service name).
  const toolHits: Array<[ToolInfo, string]> = [];
  for (const s of sockets) {
    const t = toolFor(s.process, s.path);
    // Findings go to the AI too, so a connection inside this computer is not written out here (see condenseForAI).
    const inside = s.kind === "conn" && isInside(s) && ![s.localPort, s.remotePort!].some((port) => isLogin(port, extra.rdpPort));
    if (t) toolHits.push([t, inside ? `${s.process || s.path} is running` : fmtSocket(s)]);
  }
  for (const p of extra.procs) {
    const t = toolFor(p.name, p.path);
    if (t) toolHits.push([t, `${p.name} (pid ${p.pid}) ${p.path}`.trim()]);
    else if (ODD_PLACE.test(p.path) || ROAMING_EXE.test(p.path)) {
      add(
        {
          id: `procodd-${p.path.toLowerCase()}`,
          severity: "medium",
          title: `${p.name} runs from an unusual folder and uses the network`,
          detail: "Programs that install properly do not usually run straight from AppData, Temp or Public.",
          action: "Search the file name online. If you do not recognise it, end it and scan with your antivirus.",
        },
        `${p.name} (pid ${p.pid}) ${p.path}`,
      );
    }
  }
  for (const svc of extra.services) {
    const t = toolFor(svc.name, svc.path);
    if (t) toolHits.push([t, `service ${svc.name}: ${svc.state}, starts ${svc.start}`]);
    if (/^sshd$/i.test(svc.name) && /running/i.test(svc.state)) {
      add(
        {
          id: "svc-sshd",
          severity: "medium",
          title: "The OpenSSH server is running",
          detail: "Windows does not run an SSH server unless someone turned it on.",
          action: "If you did not enable it, stop the 'OpenSSH SSH Server' service and set it to Disabled.",
        },
        `service ${svc.name}: ${svc.state}`,
      );
    }
    if (/^winrm$/i.test(svc.name) && /running/i.test(svc.state) && listenPorts.has(5985)) {
      // Already covered by the port rule; nothing extra.
    }
  }
  for (const [t, ev] of toolHits) {
    const rat = t.kind === "rat";
    add(
      {
        id: `tool-${t.name}`,
        severity: t.severity,
        title: rat ? `Signs of ${t.name}` : `${t.name} is on this computer`,
        detail: rat
          ? "This name matches remote-access malware that gives someone full control."
          : t.kind === "tunnel"
            ? "Tunnels expose this computer to the internet past your router. Attackers use them to keep a way back in."
            : t.kind === "shell"
              ? "This tool can open a remote command line. Ordinary users never need it."
              : "Remote-control software lets someone see and drive this computer. Scammers often install it during a fake support call and it stays after you delete their app.",
        action: rat
          ? "Disconnect from the internet now. Run a full scan with Microsoft Defender Offline or Malwarebytes. Change passwords from another device."
          : "If you did not install it yourself, uninstall it, then check the list below for anything that starts it again.",
      },
      ev,
    );
  }

  // 5. Remote Desktop settings, sessions and sharing.
  if (extra.rdpEnabled) {
    add(
      {
        id: "rdp-on",
        severity: extra.rdpNla === false ? "high" : "medium",
        title: extra.rdpNla === false ? "Remote Desktop is on, without sign-in protection" : "Remote Desktop is switched on",
        detail:
          extra.rdpNla === false
            ? "Remote Desktop accepts connections and Network Level Authentication is off, which makes password guessing easier."
            : "Windows is set to accept Remote Desktop connections. Home computers normally have this off.",
        action: "Settings → System → Remote Desktop → Off, unless you rely on it.",
      },
      `RDP enabled${extra.rdpNla === false ? ", NLA off" : ""}`,
    );
  }
  if (extra.assist) {
    add(
      {
        id: "assist-on",
        severity: "low",
        title: "Remote Assistance invitations are allowed",
        detail: "Someone you invite can view and control this computer. Scammers ask victims to send invitations.",
        action: "Control Panel → System → Remote settings → untick 'Allow Remote Assistance connections'.",
      },
      "Remote Assistance enabled",
    );
  }
  for (const [name, line] of macSharing) add(switchedOn(name), line);
  for (const s of extra.sessions) {
    // The number is there only while someone is connected. The state after it is in the language of Windows.
    if (/rdp-tcp#\d+/i.test(s) && !/\b(disc|down|idle|listen)\b/i.test(s)) {
      add(
        {
          id: "rdp-session",
          severity: "high",
          title: "Someone is signed in over Remote Desktop right now",
          detail: "An active Remote Desktop session exists on this computer.",
          action: "If it is not you or someone you trust, disconnect from the internet and change your Windows password.",
        },
        s,
      );
    }
    // An address or a computer name. ":0" is this computer's own screen; tmux and screen add names of their own.
    const from = s.match(/\(((?:::)?[\w][\w.:%-]*)(?: via mosh[^()]*)?\)\s*$/);
    if (from && !isLoopback(from[1]) && !/^(unix|tty|login|console)/i.test(from[1])) {
      add(
        {
          id: "unix-session",
          severity: isPrivate(from[1]) || isBareName(from[1]) ? "medium" : "high",
          title: "Someone is logged in from another address",
          detail: `A login session comes from ${from[1]}.${isBareName(from[1]) ? " The name alone does not show where that computer is." : ""}`,
          action: "If you do not recognise it, turn off Remote Login and change your password.",
        },
        s,
      );
    }
  }

  // 6. Startup entries and scheduled tasks that look like droppers.
  for (const a of extra.autoruns) {
    const cmd = a.command ?? "";
    if (ENCODED.test(cmd) || ODD_PLACE.test(cmd) || /mshta|wscript|cscript|rundll32.*,\s*#?\w+|regsvr32.*\/i:http/i.test(cmd)) {
      add(
        {
          id: `autorun-${a.name}`,
          severity: "high",
          title: `Suspicious program set to start with the computer: ${a.name}`,
          detail: "It starts from a temporary folder or runs hidden script code, which is how many backdoors survive a reboot.",
          action: "Remove this startup entry (Task Manager → Startup apps, or System Settings → Login Items) and delete the file it points to.",
        },
        `${a.where}: ${a.name} → ${cmd}`,
      );
    } else if (toolFor(a.name, cmd)) {
      add(
        {
          id: `autorun-tool-${a.name}`,
          severity: "medium",
          title: `A remote-control tool starts automatically: ${a.name}`,
          detail: "Even if you deleted the app you installed, this entry brings remote access back after every restart.",
          action: "Remove the startup entry and uninstall the tool if you do not use it.",
        },
        `${a.where}: ${a.name} → ${cmd}`,
      );
    }
  }
  for (const t of extra.tasks) {
    if (ENCODED.test(t.command) || ODD_PLACE.test(t.command) || ROAMING_EXE.test(t.command) || /mshta|wscript|cscript/i.test(t.command)) {
      add(
        {
          id: `task-${t.name}`,
          severity: "high",
          title: `Suspicious scheduled task: ${t.name.split(/[\\/]/).pop()}`,
          detail: "A scheduled task runs hidden script code or a program from a user folder. Malware uses tasks to come back after it is deleted.",
          action: "Open Task Scheduler, find this task, disable it and delete the program it runs.",
        },
        `${t.name} → ${t.command}`,
      );
    }
  }

  // 7. Antivirus tampering.
  if (extra.avRealtime === false) {
    add(
      {
        id: "av-off",
        severity: "medium",
        title: "Microsoft Defender real-time protection is off",
        detail: "Malware often switches it off. It is also off when another antivirus is installed.",
        action: "If you have no other antivirus, turn it back on in Windows Security.",
      },
      "Defender real-time protection: off",
    );
  }
  for (const x of extra.avExclusions) {
    add(
      {
        id: "av-exclusion",
        severity: ODD_PLACE.test(`${x}\\`) || /^[a-z]:\\?$/i.test(x) ? "high" : "medium",
        title: "Antivirus has folders it is told to ignore",
        detail: "Malware adds exclusions so the antivirus never looks at it.",
        action: "Windows Security → Virus & threat protection → Exclusions. Remove anything you did not add.",
      },
      x,
    );
  }

  // 8. Admin accounts: never a finding on their own, listed for the user to check.
  const people = extra.admins.filter((a) => !/^(root|_.*|NT AUTHORITY\\.*)$/i.test(a));
  if (people.length > 0) {
    add(
      {
        id: "admins",
        severity: "info",
        title: `${people.length} account${people.length === 1 ? "" : "s"} with admin rights`,
        detail: "Backdoors often add a hidden admin account. Make sure you recognise every name.",
        action: "Remove any admin account you did not create.",
      },
      people.slice(0, 6).join(", "),
    );
  }

  if (extra.adminsUnknown) {
    add(
      {
        id: "admins-unknown",
        severity: "info",
        title: "The accounts with admin rights are not in this report",
        detail: "The scanner could not list them on this computer.",
        action: "Look at them yourself: Settings → Accounts → Other users.",
      },
      "no list of administrator accounts",
    );
  }

  const gaps: Gap[] = [];
  if (format === "packetcheck" || sockets.length > 0) {
    if (listening.length === 0) gaps.push("no-listen");
    if (conns.length === 0) gaps.push("no-conns");
    if (format === "packetcheck" && (!extra.complete || extra.elevated === undefined)) gaps.push("cut");
    if (extra.allConnections === false) gaps.push("part-list");
    if (extra.unchecked) gaps.push("unchecked");
    if (notes.unread > 0) gaps.push("lines");
    if (notes.portNames.size > 0) gaps.push("port-names");
    const ownLsof = format === "lsof" && notes.users.size === 1 && !notes.users.has("root");
    const system = `${text.match(/^#PACKETCHECK v\d+ os=(\w+)/m)?.[1] ?? ""} ${os ?? ""}`;
    // On a Mac and on Linux, older versions of our scanner had only what lsof shows.
    if (ownLsof || (extra.elevated === false && extra.allConnections === undefined && system.trim() && !/windows|microsoft/i.test(system))) gaps.push("own-only");
  } else if (text.trim()) gaps.push("unreadable");
  const readsAll = gaps.length === 0;
  if (format === "packetcheck") {
    if (sockets.some((s) => !s.process)) gaps.push("some-names");
  } else if (sockets.length > 0 && !sockets.some((s) => s.process)) gaps.push("no-programs");

  const list = [...findings.values()].sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  let verdict: Verdict = "clear";
  if (sockets.length === 0 && format !== "packetcheck") verdict = "empty";
  else if (list.some((f) => f.severity === "high")) verdict = "alert";
  else if (list.some((f) => f.severity === "medium") || !readsAll) verdict = "review";

  return {
    format,
    os,
    sockets,
    listening: listening.length,
    connections: conns.length,
    publicRemotes: [...publicRemotes],
    findings: list,
    verdict,
    gaps,
    unchecked: extra.unchecked,
  };
}

/** The two ports, when a line of any report is a connection inside this computer. An open port (nothing on its other side) is not one. */
function insidePorts(line: string): number[] | null {
  const words = line.split(/[\s|]+/);
  const columns = line.match(/^(?:CONN\s+TCP\s+)?(\S+)\s+(\d{1,5})\s+(\S+)\s+(\d{1,5})(?:\s|$)/i); // our scanner, or a PowerShell table
  const arrow = words.find((word, i) => word.includes("->") && /^(tcp|udp)$/i.test(words[i - 1])); // lsof
  let ends: Array<[string, number, string?]> = [];
  if (columns) ends = [[columns[1], Number(columns[2])], [columns[3], Number(columns[4])]];
  else if (arrow) ends = arrow.split("->").map(splitHostPort);
  else if (/^(tcp|udp|estab|syn|time|clos|fin|last|unconn)/i.test(words[0])) ends = words.slice(1).filter((word) => /[^:.][\]:.]{1,3}(\*|[\w-]+)$/.test(word)).slice(0, 2).map(splitHostPort);
  if (ends.length !== 2 || ends.some(([addr]) => /^(\*|0\.0\.0\.0|::|)$/.test(addr))) return null;
  const [[localAddr, a], [remoteAddr, b]] = ends;
  return (!columns || /[.:]|^localhost$/.test(localAddr)) && isInside({ localAddr, remoteAddr }) ? [a, b] : null;
}

// The lines worth sending for the AI second opinion: without the connections inside this computer, except those to a
// login port, because a tunnel looks like that. The privacy page (/legal) promises this. A report that is still too long
// is cut at the end of a line, and the page says how much was read.
export type Condensed = { text: string; readLines: number; totalLines: number; cut: boolean };

export function condenseForAI(input: string, maxChars = 24000): Condensed {
  const text = withoutZeros(input);
  const keep: string[] = [];
  let length = 0;
  let totalLines = 0;
  let cut = false;
  const rdpPort = Number(text.match(/^[>\t ]{0,9}RDP\s+port\s+(\d+)/m)?.[1]);
  const chatter = (ports: number[] | null) => !!ports && !ports.some((port) => isLogin(port, rdpPort));
  let dropped = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line) continue;
    const clean = line.replace(/^[>|`\s]+/, "").replace(/^(\d{1,5}[.):]|[-*•])\s+/, ""); // also quoted in a mail, in a table or in a list
    if (dropped && /^\[[^\]]+\]$/.test(clean)) continue; // netstat -b: the program of the line before
    const own = clean.match(/^LISTEN\s+TCP\s+(\S+)\s+(\d+)/);
    dropped = chatter(own ? (isLoopback(own[1]) ? [Number(own[2])] : null) : insidePorts(clean));
    if (dropped) continue;
    totalLines += 1;
    const newLength = length + line.length + (keep.length ? 1 : 0);
    if (cut || newLength > maxChars) {
      // A first line that is too long by itself: send its beginning rather than nothing.
      if (totalLines === 1) return { text: line.slice(0, maxChars), readLines: 0, totalLines, cut: true };
      cut = true;
      continue;
    }
    keep.push(line);
    length = newLength;
  }
  return { text: keep.join("\n"), readLines: keep.length, totalLines, cut };
}

export const SAMPLE_WINDOWS_NETSTAT = `Active Connections

  Proto  Local Address          Foreign Address        State           PID
  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1048
  TCP    0.0.0.0:445            0.0.0.0:0              LISTENING       4
  TCP    0.0.0.0:3389           0.0.0.0:0              LISTENING       1260
  TCP    0.0.0.0:5040           0.0.0.0:0              LISTENING       6412
  TCP    0.0.0.0:7070           0.0.0.0:0              LISTENING       5532
  TCP    127.0.0.1:49671        127.0.0.1:49672        ESTABLISHED     7720
  TCP    192.168.1.24:49702     52.112.94.40:443       ESTABLISHED     9104
  TCP    192.168.1.24:49731     140.82.113.26:443      ESTABLISHED     9104
  TCP    192.168.1.24:49788     185.229.191.39:443     ESTABLISHED     5532
  TCP    192.168.1.24:49812     45.137.21.9:4444       ESTABLISHED     3316
  TCP    [::]:135               [::]:0                 LISTENING       1048
  UDP    0.0.0.0:5353           *:*                                    2216`;
