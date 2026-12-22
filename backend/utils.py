import ipaddress
import json
import re
import requests
import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

ABUSE_IP_KEY = os.getenv("ABUSE_IP_KEY")
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "anthropic/claude-haiku-5.5")
# Used only when the main model errors or returns an empty or unreadable answer.
OPENROUTER_FALLBACK_MODEL = os.getenv("OPENROUTER_FALLBACK_MODEL", "openai/gpt-4o-mini")


def extract_ips(text: str) -> list[str]:
    """
    Extract unique public IPv4 addresses from text, in the order they first appear.

    Skips anything that is not a public internet address: private and local
    ranges, 0.0.0.0, loopback, link-local, multicast, and the reserved
    documentation ranges (192.0.2.x, 198.51.100.x, 203.0.113.x). Looking those
    up on AbuseIPDB would only waste lookups.
    """
    seen: dict[str, None] = {}
    for candidate in re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", text):
        try:
            ip = ipaddress.ip_address(candidate)
        except ValueError:
            continue
        if ip.is_global and not ip.is_multicast:
            seen.setdefault(candidate, None)
    return list(seen)


PUBLIC_IPV6 = ipaddress.ip_network("2000::/3")


def count_ipv6(text: str) -> int:
    """
    How many different public IPv6 addresses a report holds. They are not looked up, so the
    visitor is told how many there were.

    netstat on Linux glues the port to the address (2607:f8b0::1:443), and netstat on a Mac can
    cut a long address short; both are only expected on lines that start with tcp or udp.
    """
    seen = set()
    for line in text.splitlines():
        netstat = re.match(r"\s*(tcp|udp)", line, re.IGNORECASE)
        for match in re.finditer(r"(?<![\w:.])[0-9a-fA-F]{1,4}:[0-9a-fA-F:]+", line):
            candidate, before, after = match.group(), line[:match.start()], line[match.end():]
            if netstat and not before.endswith("[") and not after.startswith("."):
                candidate = candidate.rsplit(":", 1)[0]
            try:
                ip = ipaddress.IPv6Address(candidate)
            except ValueError:
                if netstat and after.startswith(".") and candidate[0] in "23" and candidate.count(":") > 1:
                    seen.add(candidate.lower())  # cut short by netstat, still an address we did not check
                continue
            if ip in PUBLIC_IPV6 and ip.is_global:
                seen.add(ip)
    return len(seen)


def coverage_text(lookups: dict, report_cut: bool) -> str:
    """What the check did not cover, for the model. Empty when nothing was missed."""
    missed = lookups["found"] - lookups["checked"]
    notes = []
    if report_cut:
        notes.append(
            "The report was too long, so you see only its first part. Say nothing about the rest, and do not "
            "say that the whole report or the whole computer is fine."
        )
    if missed or lookups["ipv6"]:
        notes.append(
            f"{missed} public IPv4 and {lookups['ipv6']} public IPv6 addresses in the report were not checked. "
            "Do not call them safe or unreported."
        )
    return " ".join(notes)


def check_ip_abuse(ip: str) -> dict:
    """
    Check IP address against AbuseIPDB API v2.
    
    Args:
        ip: IP address to check
        
    Returns:
        JSON response from AbuseIPDB API
        
    Raises:
        requests.RequestException: If API request fails
    """
    url = "https://api.abuseipdb.com/api/v2/check"
    headers = {
        "Key": ABUSE_IP_KEY,
        "Accept": "application/json"
    }
    params = {
        "ipAddress": ip,
        "maxAgeInDays": 90
    }
    
    response = requests.get(url, headers=headers, params=params, timeout=10)
    response.raise_for_status()  # Raise exception for bad status codes
    return response.json()


class AIError(ValueError):
    """The model gave no usable answer after every attempt."""


def _message_text(message: dict) -> str:
    """The reply text, whether the API sent a string or a list of parts."""
    content = message.get("content")
    if isinstance(content, list):
        content = "".join(p.get("text", "") for p in content if isinstance(p, dict))
    return (content or "").strip()


def _parse_json(text: str) -> dict:
    """The JSON object in a reply, allowing for code fences or a sentence around it."""
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise AIError("model did not return JSON")
    try:
        parsed = json.loads(text[start:end + 1])
    except json.JSONDecodeError as error:
        raise AIError(f"model returned broken JSON ({error.msg})") from None
    if not isinstance(parsed, dict):
        raise AIError("model did not return a JSON object")
    return parsed


def _text(value) -> str:
    """A text field of the model's JSON; a missing or null one is empty, not the word "None"."""
    return "" if value is None else str(value).strip()


def _says_something(parsed: dict) -> bool:
    """Whether a scan answer has any text to show: a verdict word alone is not an answer."""
    items = [i for i in (parsed.get("items") or []) if isinstance(i, dict)]
    return bool(
        _text(parsed.get("headline")) or _text(parsed.get("summary"))
        or any(_text(i.get("title")) or _text(i.get("explanation")) for i in items)
    )


def _chat(messages: list[dict], max_tokens: int, effort: str = "low", json_mode: bool = False):
    """
    Call OpenRouter and return (text or parsed JSON, model used, usage).

    Claude models on OpenRouter think by default, and thinking shares the
    max_tokens budget, which can leave the answer empty. So thinking is kept
    low, and an empty or unreadable answer is retried once without thinking,
    then once on the fallback model.
    """
    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY environment variable is not set")

    attempts = [(OPENROUTER_MODEL, effort, 45)]
    if effort != "none":
        attempts.append((OPENROUTER_MODEL, "none", 30))
    if OPENROUTER_FALLBACK_MODEL and OPENROUTER_FALLBACK_MODEL != OPENROUTER_MODEL:
        attempts.append((OPENROUTER_FALLBACK_MODEL, None, 30))

    last_error = "no attempt made"
    for model, attempt_effort, timeout in attempts:
        payload = {"model": model, "messages": messages, "max_tokens": max_tokens}
        if attempt_effort is not None:
            payload["reasoning"] = {"effort": attempt_effort, "exclude": True}
        if not model.startswith("anthropic/"):
            payload["temperature"] = 0.1
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        try:
            response = requests.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}", "Content-Type": "application/json"},
                json=payload,
                timeout=timeout,
            )
            response.raise_for_status()
            data = response.json()
            choices = data.get("choices") or []
            if not choices:
                raise AIError("model returned no answer")
            text = _message_text(choices[0].get("message") or {})
            if not text:
                reason = choices[0].get("finish_reason") or "unknown"
                raise AIError(f"model returned an empty answer (finish reason: {reason})")
            result = _parse_json(text) if json_mode else text
            if json_mode and not _says_something(result):
                raise AIError("model returned an empty answer (no headline, summary or items)")
            return result, model, data.get("usage", {})
        except (requests.RequestException, AIError, ValueError) as error:
            last_error = str(error)[:200]
            print(f"AI attempt failed: model={model} effort={attempt_effort}: {last_error}", flush=True)
    raise AIError(last_error)


def reputation_text(risk_score: int, reports: int | None) -> str:
    """The AbuseIPDB result in words. A score of 0 can still have reports behind it, so both are named."""
    if reports is None:
        count = "report count unknown"
    elif reports == 0:
        count = "no reports in the last 90 days"
    else:
        count = f"{reports} report{'' if reports == 1 else 's'} in the last 90 days"
    return f"abuse score {risk_score} of 100, {count}"


def explain_ip_activity(ip: str, log_lines: list[str], risk_score: int, reports: int | None) -> str:
    """
    Ask OpenRouter to explain why an IP is suspicious and what to do next.
    """
    # Keep prompt concise and limit log context to reduce token usage.
    context_lines = log_lines[:3] if log_lines else []
    context_text = "\n".join(context_lines) if context_lines else "(no matching log lines)"

    text, _, _ = _chat(
        [
            {
                "role": "system",
                "content": "You are a security analyst. Respond in 3-6 short bullet points.",
            },
            {
                "role": "user",
                "content": (
                    "Given the suspicious IP and log context, explain why it may be attacking "
                    "a server and what the operator should do next.\n\n"
                    f"IP: {ip}\n"
                    f"AbuseIPDB: {reputation_text(risk_score, reports)}\n"
                    f"Log context:\n{context_text}"
                ),
            },
        ],
        max_tokens=400,
        effort="none",
    )
    return text


SCAN_SYSTEM_PROMPT = """You are PacketCheck, a calm security analyst helping a non-expert decide whether
someone has remote access to their computer (Remote Desktop, VNC, remote-control apps,
remote-access trojans, tunnels, leftover backdoors after a scam or a fishy download).

You receive a snapshot report (open ports, live connections, sessions, remote-control
services, startup entries, admin accounts), the findings of a rule-based pre-check, and
reputation data for the public IPs it talks to. The first line names the operating system.

How to work:
- Read every line of the report, not just the rule-based findings. The rules only know
  port numbers and app names, so you must catch what they miss, for example:
  - crypto miners (xmrig and similar) or anything burning CPU for someone else;
  - Tor, DNS tunnels (dnscat, iodine) or other tools that hide traffic;
  - shells or scripting tools (bash, sh, zsh, nc, python, osascript, powershell, cmd)
    listening on a port, or connecting out to unusual ports;
  - programs running from temporary, hidden, cache or shared folders (Temp, /tmp,
    /private/tmp, /Users/Shared, Caches, AppData, names starting with a dot);
  - startup entries that copy the name of Apple, Google, Microsoft or Adobe but run from an
    odd place or run a shell, and entries with random-looking names;
  - names that imitate system processes from another OS (kworker on a Mac, svchost outside
    System32);
  - remote sessions from an internet address, especially as root or Administrator;
  - admin accounts the owner probably did not create, such as "support", "helpdesk",
    "admin2" or "tech".
- Every rule-based finding marked high must appear in your items: confirm it, or downgrade
  it and say why. Never drop it silently.
- Group lines that belong together into one item (the same program seen as a connection,
  a listener and a startup entry is one item, with the startup entry as part of the fix).
- Reputation: each address comes with an abuse score (0 to 100) and its number of reports in the
  last 90 days. Say "no reports" only when the report count is given as "no reports". A low score,
  even 0, can still have reports: then give the score and the count, and never say that nothing was
  reported. No reports does not mean "safe" either.
  Never call an address risky because of its score unless the score is 25 or more; judge it
  by the program and port instead. Private and reserved addresses are not looked up,
  and an address missing from the list was not checked: never say that it has no reports.
- Say plainly what is normal (browsers on 443, Windows on 135/445/5040, Apple and
  Microsoft services) so the user can relax, but only when there is room.
- Never invent processes, IPs, paths or files that are not in the report.

How to write:
- For someone who is not technical: short sentences, no jargon without a short gloss.
- Name the exact program, port, path or account in each title.
- Each action must say where to click on this operating system and what to remove, with
  the exact path when the report shows one (for example: "Open Activity Monitor, select
  xmrig, click Stop, then delete /Users/name/.xmrig"). Never tell the user to run downloaded
  scripts or turn off security features.
- When the computer looks deeply compromised (an attacker as root or admin, a fake system
  startup entry, several backdoors), say in next_steps that removing items one by one may
  not be enough, and that backing up files and reinstalling the system, or a trusted local
  repair shop, is the safe option.
- next_steps are in order, starting with disconnecting from the internet when the verdict is
  "alert", and changing important passwords from a different device.

Reply with JSON only, exactly this shape:
{"verdict": "clear" | "review" | "alert",
 "headline": "one sentence, max 90 characters",
 "summary": "2-4 sentences in plain language",
 "items": [{"title": "...", "severity": "high" | "medium" | "low" | "ok",
            "explanation": "1-2 sentences", "action": "1-2 sentences"}],
 "next_steps": ["up to 5 short steps in order"]}
List up to 10 items, most serious first. Include an "ok" item only when fewer than 10
problems were found, and at most one."""


def explain_scan(report: str, local_findings: list[dict], ip_reputation: list[dict], coverage: str = "") -> dict:
    """
    Ask the model for a plain-language verdict on a remote-access scan.
    Returns the parsed JSON object described in SCAN_SYSTEM_PROMPT.
    """
    findings_text = "\n".join(
        f"- [{f.get('severity')}] {f.get('title')}: {'; '.join(f.get('evidence', [])[:3])}"
        for f in local_findings
    ) or "- none"
    rep_text = "\n".join(
        f"- {r['ip']}: {reputation_text(r['risk_score'], r.get('reports'))}, {r.get('country') or '??'}, {r.get('owner') or 'unknown owner'}"
        for r in ip_reputation
    ) or "- not checked"
    coverage_part = f"Not covered by this check:\n{coverage}\n\n" if coverage else ""

    parsed, model, usage = _chat(
        [
            {"role": "system", "content": SCAN_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"Rule-based findings:\n{findings_text}\n\n"
                    f"IP reputation:\n{rep_text}\n\n"
                    f"{coverage_part}"
                    f"Report:\n{report}"
                ),
            },
        ],
        max_tokens=6000,
        effort="low",
        json_mode=True,
    )

    verdict = parsed.get("verdict") if parsed.get("verdict") in ("clear", "review", "alert") else "review"
    items = []
    for item in (parsed.get("items") or [])[:10]:
        if not isinstance(item, dict):
            continue
        items.append({
            "title": _text(item.get("title"))[:160],
            "severity": item.get("severity") if item.get("severity") in ("high", "medium", "low", "ok") else "low",
            "explanation": _text(item.get("explanation"))[:600],
            "action": _text(item.get("action"))[:400],
        })
    return {
        "verdict": verdict,
        "headline": _text(parsed.get("headline"))[:160],
        "summary": _text(parsed.get("summary"))[:1200],
        "items": items,
        "next_steps": [str(s)[:240] for s in (parsed.get("next_steps") or [])[:5]],
        "model": model,
        "tokens": usage,
    }
