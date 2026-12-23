#!/bin/sh
# PacketCheck quick scan for macOS and Linux.
#
# Read-only: it looks, it changes nothing, and it sends nothing anywhere.
# It lists open ports, live connections, remote logins, remote-control tools,
# things that start automatically and admin accounts, then saves a report you
# can paste at packetcheck.net.
#
#   sh packetcheck-scan.sh
#
# It needs no administrator rights. A "?" in the report is a program of the system
# or of another user: only an administrator can see its name.

TOOLS='teamviewer|anydesk|rustdesk|screenconnect|connectwise|splashtop|logmein|gotoassist|ammyy|vnc|x11vnc|netsupport|atera|meshagent|simplehelp|supremo|remotepc|zohoassist|dwagent|radmin|action1|kaseya|tacticalrmm|ngrok|cloudflared|chisel|frpc|frps|socat|ncat|netcat|remoting_host|chrome-remote-desktop|beyondtrust|bomgar|nomachine|nxserver|pulseway|ninjarmm|syncro|meterpreter|sliver|havoc|hoptodesk|(^|[^u])todesk|getscreen'
OS=$(uname -s)
START=$(date +%s)

emit() {
  # Join arguments with tabs; strip tabs and newlines inside fields.
  first=1
  for f in "$@"; do
    f=$(printf '%s' "$f" | tr '\t\n\r' '   ')
    if [ $first -eq 1 ]; then printf '%s' "$f"; first=0; else printf '\t%s' "$f"; fi
  done
  printf '\n'
}

# The steps that gave no data. While there is one, this scan never says that nothing was found.
MISSING=
miss() { MISSING="${MISSING:+$MISSING, }$1"; }

printf '\n  PacketCheck quick scan\n  Read-only. Nothing is changed or uploaded.\n\n'

# The report of an earlier scan can belong to an administrator. Then take the next name, and never open the old one.
FIRST="${PACKETCHECK_OUT:-$HOME/packetcheck-report.txt}"
OUT=
for f in "$FIRST" "${FIRST%.txt}-2.txt" "${FIRST%.txt}-3.txt" "${FIRST%.txt}-4.txt" "${FIRST%.txt}-5.txt"; do
  if (: > "$f") 2>/dev/null; then OUT=$f; break; fi
done
if [ -z "$OUT" ]; then
  DIR=$(mktemp -d "${TMPDIR:-/tmp}/packetcheck.XXXXXX" 2>/dev/null) && OUT="$DIR/packetcheck-report.txt"
fi
if [ -z "$OUT" ] || ! (: > "$OUT") 2>/dev/null; then
  printf '  The report could not be saved, so nothing was checked.\n  Make sure that you can save files in your home folder, and run the scan again.\n\n'
  exit 1
fi

{
  echo "#PACKETCHECK v1 os=$(echo "$OS" | tr 'A-Z' 'a-z') date=$(date -u +%Y-%m-%dT%H:%M:%S)"
  if [ "$OS" = "Darwin" ]; then
    emit INFO os "macOS $(sw_vers -productVersion 2>/dev/null)"
  else
    emit INFO os "$(. /etc/os-release 2>/dev/null; echo "${PRETTY_NAME:-Linux}")"
  fi
  emit INFO elevated "$([ "$(id -u)" = "0" ] && echo 1 || echo 0)"
} > "$OUT"

echo '  [1/5] Network connections'
# The system's own list: open ports and connections of every user, but no program names.
FULL=1
if [ "$OS" = "Darwin" ]; then LIST=$(netstat -anl -p tcp 2>/dev/null) || FULL=0
elif ! LIST=$(ss -tan 2>/dev/null); then
  # Keep what ss gave before its error, and add what netstat gives. Double lines are dropped below.
  OTHER=$(LC_ALL=C netstat -tan 2>/dev/null) || FULL=0
  case "$OTHER" in *LISTEN*|*ESTAB*) ;; *) FULL=0 ;; esac
  LIST="$LIST
$OTHER"
fi
# lsof names the program, but without sudo it sees only your own ones. So first its lines (O), then what only the
# system's list has (S), with a "?" for the program. P: every running program with its path.
{
  ps -axo pid=,comm= 2>/dev/null | sed 's/^ */P /'
  lsof -nP -iTCP -sTCP:LISTEN,ESTABLISHED,SYN_SENT 2>/dev/null | sed 's/^/O /'
  printf '%s\n' "$LIST" | sed 's/^/S /'
} | awk -v full="$FULL" '
  # "address:port", or "address.port" on a Mac
  function cut_port(s) {
    sub(/^\[/, "", s)
    if (!match(s, /[:.][0-9*]+$/)) { addr = s; port = ""; return }
    addr = substr(s, 1, RSTART - 1); port = substr(s, RSTART + 1); sub(/\]/, "", addr) # ss: [::1]%lo:22
  }
  function row(l, r, state, pid, name, path,    la, lp, key) {
    cut_port(l); la = addr; lp = port
    # A door only for this computer must not hide the same port open to others.
    key = (la ~ /^(127\.|::1(%|$)|::ffff:127\.)/ ? "own " : "open ") lp
    if (r != "") {
      cut_port(r); key = tolower(addr)
      sub(/^::ffff:/, "", key); sub(/%.*/, "", key); sub(/^fe80:.*/, "fe80", key) # lsof and netstat write these in two ways
      key = lp " " key " " port
    }
    if (name == "?" && key in seen) return
    seen[key] = 1
    if (r == "") print "LISTEN\tTCP\t" la "\t" lp "\t" pid "\t" name "\t" path
    else print "CONN\tTCP\t" la "\t" lp "\t" addr "\t" port "\t" state "\t" pid "\t" name "\t" path
  }
  { gsub(/\t/, " ") }
  $1 == "P" { pid = $2; sub(/^P [0-9]+ +/, ""); paths[pid] = $0; next }
  $1 == "O" && $11 == "(LISTEN)" { row($10, "", "", $3, $2, paths[$3]) }
  $1 == "O" && $11 ~ /^\((ESTABLISHED|SYN_SENT)\)$/ { split($10, end, "->"); row(end[1], end[2], substr($11, 2, length($11) - 2), $3, $2, paths[$3]) }
  $1 == "S" && /LISTEN/   { lines++; row($5, "", "", "", "?", "") }
  $1 == "S" && /ESTAB/    { lines++; row($5, $6, "ESTABLISHED", "", "?", "") }
  $1 == "S" && /SYN.SENT/ { row($5, $6, "SYN_SENT", "", "?", "") }
  END { print "INFO\tconnections\t" (full && lines ? "all" : "part") }' >> "$OUT"
command -v lsof >/dev/null 2>&1 || miss 'program names of the connections'

echo '  [2/5] Remote logins and sharing'
WHO=$(who 2>/dev/null) || miss 'who is logged in'
printf '%s\n' "$WHO" | grep . | while read -r line; do emit SESSION "$line" >> "$OUT"; done
if [ "$OS" = "Darwin" ]; then
  SWITCHES=$(launchctl print-disabled system 2>/dev/null)
  [ -n "$SWITCHES" ] || miss 'sharing settings'
  printf '%s\n' "$SWITCHES" | grep -E '"com.openssh.sshd"|"com.apple.screensharing"' | while read -r line; do emit SHARING "$line" >> "$OUT"; done
  # macOS keeps this file while Remote Management is on.
  [ -e "/Library/Application Support/Apple/Remote Desktop/RemoteManagement.launchd" ] && emit SHARING '"com.apple.RemoteManagement" => enabled' >> "$OUT"
fi

echo '  [3/5] Remote-control programs'
PROGRAMS=$(ps -axo pid=,comm= 2>/dev/null)
[ -n "$PROGRAMS" ] || miss 'running programs'
printf '%s\n' "$PROGRAMS" | grep -Ei "^ *[0-9]+ +(/tmp/|/var/tmp/|/dev/shm/|/private/tmp/)|$TOOLS" | while read -r pid comm; do
  emit PROC "$(basename -- "$comm")" "$pid" "$comm" >> "$OUT"
done

echo '  [4/5] Things that start automatically'
if [ "$OS" = "Darwin" ]; then
  for dir in /Library/LaunchAgents /Library/LaunchDaemons "$HOME/Library/LaunchAgents"; do
    [ -d "$dir" ] || continue
    [ -r "$dir" ] || miss "$dir"
    for f in "$dir"/*.plist; do
      [ -f "$f" ] || continue
      prog=$(plutil -extract Program raw "$f" 2>/dev/null || plutil -extract ProgramArguments.0 raw "$f" 2>/dev/null)
      emit AUTORUN "$dir" "$(basename "$f")" "$prog" >> "$OUT"
    done
  done
else
  crontab -l 2>/dev/null | grep -v '^#' | grep -v '^$' | while read -r line; do emit TASK "user-crontab" "$line" >> "$OUT"; done
  for f in /etc/cron.d/*; do [ -f "$f" ] && emit TASK "/etc/cron.d" "$(basename "$f")" >> "$OUT"; done
  UNITS=$(systemctl list-unit-files --type=service --state=enabled --no-legend 2>/dev/null | awk '{print $1}')
  [ -n "$UNITS" ] || miss 'services that start automatically'
  printf '%s\n' "$UNITS" | grep . | while read -r unit; do
    exe=$(systemctl show -p ExecStart --value "$unit" 2>/dev/null | sed -n 's/.*path=\([^ ;]*\).*/\1/p')
    emit AUTORUN systemd "$unit" "$exe" >> "$OUT"
  done
  for f in "$HOME"/.config/autostart/*.desktop; do [ -f "$f" ] && emit AUTORUN autostart "$(basename "$f")" "$(grep -m1 '^Exec=' "$f" | cut -d= -f2-)" >> "$OUT"; done
fi

echo '  [5/5] Administrator accounts'
if [ "$OS" = "Darwin" ]; then
  ADMINS=$(dscl . -read /Groups/admin GroupMembership 2>/dev/null)
  [ -n "$ADMINS" ] || miss 'administrator accounts'
  printf '%s\n' "$ADMINS" | cut -d: -f2- | tr ' ' '\n' | grep -v '^$' | while read -r u; do emit ADMIN "$u" local >> "$OUT"; done
else
  [ -n "$(getent group 2>/dev/null)" ] || miss 'administrator accounts'
  for g in sudo wheel admin; do
    getent group "$g" 2>/dev/null | cut -d: -f4 | tr ',' '\n' | grep -v '^$' | while read -r u; do emit ADMIN "$u" "$g" >> "$OUT"; done
  done
fi
if [ -f "$HOME/.ssh/authorized_keys" ]; then
  emit SSHKEYS "$HOME/.ssh/authorized_keys" "$(grep -cv '^#' "$HOME/.ssh/authorized_keys" 2>/dev/null)" >> "$OUT"
fi

[ -z "$MISSING" ] || emit INFO unchecked "$MISSING" >> "$OUT"
END=$(date +%s)
emit INFO seconds "$((END - START))" >> "$OUT"

# Quick summary. The full read happens on packetcheck.net.
L=$(grep -c '^LISTEN' "$OUT"); C=$(grep -c '^CONN' "$OUT")
printf '\n  Done in %ss. %s open ports, %s live connections.\n' "$((END - START))" "$L" "$C"
FOUND=0
if grep -Eq "^LISTEN	[^	]*	[^	]*	(22|5900|3389)	" "$OUT"; then
  echo '  ! Remote login or screen sharing is listening (port 22, 5900 or 3389). If you did not turn it on, turn it off.'; FOUND=1
fi
if grep -Eq '^SESSION.*\([0-9a-fA-F.:]+\)' "$OUT"; then
  echo '  ! Someone is logged in from another address right now. Check the report.'; FOUND=1
fi
T=$(grep '^PROC' "$OUT" | cut -f2 | sort -u | tr '\n' ' ')
if [ -n "$T" ]; then echo "  ! Remote-control or unusual programs running: $T"; FOUND=1; fi
[ "$L" -gt 0 ] || miss 'open ports'
[ "$C" -gt 0 ] || miss 'live connections'
grep -q '^INFO	connections	all' "$OUT" || miss 'the full list of connections'
tail -n 1 "$OUT" | grep -q '^INFO	seconds' || miss 'the end of the report (is the disk full?)'
if [ -n "$MISSING" ]; then echo "  ! Could not be checked: $MISSING. So we can't say all clear here."
elif [ $FOUND -eq 0 ]; then echo '  No obvious remote access spotted in the quick check.'; fi

# Copy the log to the clipboard and open the file, so the next step is just "paste".
# Skipped quietly when the tool is missing. Neither step changes anything on the system.
COPIED=0
if [ -n "$PACKETCHECK_NOCLIP" ]; then :
elif command -v pbcopy >/dev/null 2>&1; then pbcopy < "$OUT" 2>/dev/null && COPIED=1
elif command -v wl-copy >/dev/null 2>&1 && [ -n "$WAYLAND_DISPLAY" ]; then wl-copy < "$OUT" 2>/dev/null && COPIED=1
elif command -v xclip >/dev/null 2>&1 && [ -n "$DISPLAY" ]; then xclip -selection clipboard < "$OUT" 2>/dev/null && COPIED=1
fi

if [ -n "$PACKETCHECK_NOOPEN" ]; then :
elif [ "$OS" = "Darwin" ] && command -v open >/dev/null 2>&1; then open "$OUT" >/dev/null 2>&1 || true
elif command -v xdg-open >/dev/null 2>&1 && { [ -n "$DISPLAY" ] || [ -n "$WAYLAND_DISPLAY" ]; }; then
  (xdg-open "$OUT" >/dev/null 2>&1 &) || true
fi

printf '\n  Report saved to: %s\n' "$OUT"
if [ "$COPIED" = "1" ]; then
  echo '  Log copied. Paste it on packetcheck.net'
else
  echo '  Open the file above, copy everything in it, and paste it on packetcheck.net'
fi
printf '  (Paste it at https://packetcheck.net/#check for the full free read.)\n\n'
