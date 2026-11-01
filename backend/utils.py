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
    
    response = requests.get(url, headers=headers, params=params)
    response.raise_for_status()  # Raise exception for bad status codes
    return response.json()


def explain_ip_activity(ip: str, log_lines: list[str]) -> str:
    """
    Ask OpenRouter to explain why an IP is suspicious and what to do next.
    """
    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY environment variable is not set")

    url = "https://openrouter.ai/api/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
    }

    # Keep prompt concise and limit log context to reduce token usage.
    context_lines = log_lines[:3] if log_lines else []
    context_text = "\n".join(context_lines) if context_lines else "(no matching log lines)"

    payload = {
        "model": OPENROUTER_MODEL,
        "messages": [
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
                    f"Log context:\n{context_text}"
                ),
            },
        ],
        "temperature": 0.2,
        "max_tokens": 200,
    }

    response = requests.post(url, headers=headers, json=payload, timeout=20)
    response.raise_for_status()
    data = response.json()

    choices = data.get("choices", [])
    if not choices:
        raise ValueError("OpenRouter response missing choices")
    message = choices[0].get("message", {})
    content = message.get("content", "").strip()
    if not content:
        raise ValueError("OpenRouter response missing content")
    return content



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
- Reputation: an abuse score of 0 means "no reports", not "safe" and not "suspicious".
  Never call an address risky because of its score unless the score is 25 or more; judge it
  by the program and port instead. Private and reserved addresses are not looked up.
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


def explain_scan(report: str, local_findings: list[dict], ip_reputation: list[dict]) -> dict:
    """
    Ask the model for a plain-language verdict on a remote-access scan.
    Returns the parsed JSON object described in SCAN_SYSTEM_PROMPT.
    """
    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY environment variable is not set")

    findings_text = "\n".join(
        f"- [{f.get('severity')}] {f.get('title')}: {'; '.join(f.get('evidence', [])[:3])}"
        for f in local_findings
    ) or "- none"
    rep_text = "\n".join(
        f"- {r['ip']}: abuse score {r['risk_score']}, {r.get('country') or '??'}, {r.get('owner') or 'unknown owner'}"
        for r in ip_reputation
    ) or "- not checked"

    payload = {
        "model": OPENROUTER_MODEL,
        "messages": [
            {"role": "system", "content": SCAN_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"Rule-based findings:\n{findings_text}\n\n"
                    f"IP reputation:\n{rep_text}\n\n"
                    f"Report:\n{report}"
                ),
            },
        ],
        "temperature": 0.1,
        "max_tokens": 2500,
        "response_format": {"type": "json_object"},
    }
    response = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}", "Content-Type": "application/json"},
        json=payload,
        timeout=45,
    )
    response.raise_for_status()
    data = response.json()
    choices = data.get("choices", [])
    if not choices:
        raise ValueError("model returned no answer")
    content = (choices[0].get("message", {}).get("content") or "").strip()
    # Some models wrap JSON in a code fence despite response_format.
    if content.startswith("```"):
        content = content.strip("`")
        content = content[content.find("{"):]
    start, end = content.find("{"), content.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("model did not return JSON")
    parsed = json.loads(content[start:end + 1])

    verdict = parsed.get("verdict") if parsed.get("verdict") in ("clear", "review", "alert") else "review"
    items = []
    for item in (parsed.get("items") or [])[:10]:
        if not isinstance(item, dict):
            continue
        items.append({
            "title": str(item.get("title", ""))[:160],
            "severity": item.get("severity") if item.get("severity") in ("high", "medium", "low", "ok") else "low",
            "explanation": str(item.get("explanation", ""))[:600],
            "action": str(item.get("action", ""))[:400],
        })
    return {
        "verdict": verdict,
        "headline": str(parsed.get("headline", ""))[:160],
        "summary": str(parsed.get("summary", ""))[:1200],
        "items": items,
        "next_steps": [str(s)[:240] for s in (parsed.get("next_steps") or [])[:5]],
        "model": OPENROUTER_MODEL,
        "tokens": data.get("usage", {}),
    }
