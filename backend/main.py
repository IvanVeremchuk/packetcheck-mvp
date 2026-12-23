from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from utils import extract_ips, count_ipv6, coverage_text, check_ip_abuse, explain_ip_activity, explain_scan
import repeats
import json
import os
import jwt
import requests
import threading
from contextlib import contextmanager
from datetime import datetime
from jwt import InvalidTokenError, PyJWKClient

# Load environment variables from .env file
load_dotenv()

app = FastAPI()

# AI checks included each month. Credits from one-time packs are used after these.
FREE_TIER_LIMIT = int(os.getenv("FREE_MONTHLY_CHECKS", "3"))
PRO_MONTHLY_LIMIT = int(os.getenv("PRO_MONTHLY_CHECKS", "150"))
MAX_SCAN_CHARS = 60_000
MAX_IP_LOOKUPS = 12  # addresses per check, log or scan
# AI explanations per log check. Each one takes a model call the visitor waits for, one after another,
# and explanations of several bad addresses in one log read much the same.
MAX_IP_EXPLANATIONS = 3

# Add CORS middleware with explicit allowed frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://packetcheck.net",
        "https://www.packetcheck.net",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["X-Usage", "X-Addresses"],
)


def _get_clerk_jwks_client() -> PyJWKClient:
    clerk_issuer = os.getenv("CLERK_ISSUER")
    if not clerk_issuer:
        raise HTTPException(
            status_code=500,
            detail="CLERK_ISSUER environment variable is not set",
        )
    jwks_url = os.getenv("CLERK_JWKS_URL", f"{clerk_issuer.rstrip('/')}/.well-known/jwks.json")
    return PyJWKClient(jwks_url)


def verify_clerk_token(authorization: str = Header(default=None)) -> str:
    """
    Validate Clerk bearer token and return the authenticated Clerk user ID (sub).
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token")

    clerk_issuer = os.getenv("CLERK_ISSUER")
    if not clerk_issuer:
        raise HTTPException(
            status_code=500,
            detail="CLERK_ISSUER environment variable is not set",
        )

    clerk_audience = os.getenv("CLERK_AUDIENCE")

    try:
        signing_key = _get_clerk_jwks_client().get_signing_key_from_jwt(token).key
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256"],
            issuer=clerk_issuer,
            audience=clerk_audience if clerk_audience else None,
            options={"verify_aud": bool(clerk_audience)},
        )
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token subject")
        return user_id
    except InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def _get_clerk_user_metadata(user_id: str) -> dict:
    """Fetch user from Clerk API and return public_metadata."""
    secret_key = os.getenv("CLERK_SECRET_KEY")
    if not secret_key:
        return {}
    url = f"https://api.clerk.com/v1/users/{user_id}"
    resp = requests.get(url, headers={"Authorization": f"Bearer {secret_key}"}, timeout=10)
    if resp.status_code != 200:
        return {}
    data = resp.json()
    return data.get("public_metadata") or {}


def _update_clerk_user_metadata(user_id: str, public_metadata: dict) -> bool:
    """Update user public_metadata via Clerk API."""
    secret_key = os.getenv("CLERK_SECRET_KEY")
    if not secret_key:
        return False
    url = f"https://api.clerk.com/v1/users/{user_id}/metadata"
    resp = requests.patch(
        url,
        headers={"Authorization": f"Bearer {secret_key}", "Content-Type": "application/json"},
        json={"public_metadata": public_metadata},
        timeout=10,
    )
    return resp.status_code == 200


def _credits_bought(metadata: dict) -> int:
    """Every credit bought: one entry in "packs" for each pack, plus the older total in "credits"."""
    packs = metadata.get("packs")
    values = packs.values() if isinstance(packs, dict) else []
    per_pack = sum(max(int(v), 0) for v in values if isinstance(v, (int, float)) and not isinstance(v, bool))
    return int(metadata.get("credits", 0) or 0) + per_pack


def _allowance(metadata: dict) -> dict:
    """
    What an account has left, and which allowance pays for the next check.

    Order: the monthly allowance (free or Pro), then prepaid credits. Credits
    bought and credits spent are kept apart, each written by one side only, so
    a purchase and a charge can never overwrite each other:
    - "packs": one entry per pack bought. Only the Stripe webhook adds to it.
    - "credits": packs from before "packs" existed, and credits given by hand.
    - "credits_used": every credit spent. Only this backend changes it.
    """
    plan = metadata.get("plan", "free")
    limit = PRO_MONTHLY_LIMIT if plan == "pro" else FREE_TIER_LIMIT
    month = datetime.utcnow().strftime("%Y-%m")
    count = int(metadata.get("analyses_count", 0) or 0)
    if metadata.get("analyses_month", "") != month:
        count = 0
    credits_used = int(metadata.get("credits_used", 0) or 0)
    credits = max(_credits_bought(metadata) - credits_used, 0)

    source = None
    if count < limit:
        source = "monthly"
    elif credits > 0:
        source = "credits"
    return {
        "plan": plan,
        "limit": limit,
        "month": month,
        "count": count,
        "credits_used": credits_used,
        "credits": credits,
        "source": source,
    }


def reserve_usage(user_id: str) -> dict:
    """
    Make sure one check can be paid for, without charging yet.

    Raises 403 when nothing is left. Pass the returned metadata to
    commit_usage() once the check has succeeded, so failures cost nothing.
    """
    metadata = _get_clerk_user_metadata(user_id)
    allowance = _allowance(metadata)
    if allowance["source"] is None:
        raise HTTPException(
            status_code=403,
            detail=(
                f"You've used this month's {allowance['limit']} AI checks. "
                "A 10-check pack is $3 and never expires."
            ),
        )
    return metadata


def commit_usage(user_id: str, reserved: dict) -> dict:
    """
    Charge one check. Returns what is left.

    The account is read again, because a check can take a minute and the
    customer may have bought something meanwhile. Only the counters this
    backend owns are written; Clerk merges them into the rest. The answer is
    ready at this point, so a problem here is logged and never hides it.
    """
    try:
        metadata = _get_clerk_user_metadata(user_id) or reserved
    except requests.RequestException:
        metadata = reserved
    left = _allowance(metadata)

    if left["source"] == "monthly":
        left["count"] += 1
        change = {"analyses_month": left["month"], "analyses_count": left["count"]}
    elif left["source"] == "credits":
        left["credits_used"] += 1
        left["credits"] -= 1
        change = {"credits_used": left["credits_used"]}
    else:
        change = None

    if change:
        try:
            saved = _update_clerk_user_metadata(user_id, change)
        except requests.RequestException:
            saved = False
        if not saved:
            print("Usage was not saved: the check was delivered without a charge", flush=True)

    return _usage(left)


def _usage(left: dict) -> dict:
    """What the page shows as checks left."""
    return {
        "plan": left["plan"],
        "monthly_left": max(left["limit"] - left["count"], 0),
        "credits": left["credits"],
    }


_running_checks: set[str] = set()
_running_lock = threading.Lock()


@contextmanager
def one_check_at_a_time(user_id: str):
    """
    Hold the account's only place for a running check, log or scan.

    A check is charged at its end, so without this, many sent at once would all
    pass the "is anything left" test and share one charge. The place is given
    back however the check ends. A visitor who leaves does not stop the check,
    so it is given back when the work is done. Holds for one server process.
    """
    with _running_lock:
        if user_id in _running_checks:
            raise HTTPException(
                status_code=409,
                detail=BUSY,
            )
        _running_checks.add(user_id)
    try:
        yield
    finally:
        with _running_lock:
            _running_checks.discard(user_id)


BUSY = "You already have a check running. Wait for it to finish."


class CheckRequest(BaseModel):
    # Made by the page for each check. Random, it says nothing about the visitor.
    check_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9-]{8,64}$")
    repeat: bool = False  # only asks for the answer to check_id: never runs or charges anything


def answer_once(user_id: str, kind: str, req: CheckRequest, response: Response, run):
    """
    Run one check, or give the answer of the same check again without a charge (see repeats.py).

    run() returns (body, usage), with usage None when nothing was charged. The X- headers it sets belong to
    the answer. A page from before check numbers sends none; then every request is a check of its own.
    """
    def run_alone():
        with one_check_at_a_time(user_id):
            body, usage = run()
        headers = {name: value for name, value in response.headers.items() if name.startswith("x-")}
        return (body, usage, headers), usage is not None

    if req.check_id is None and not req.repeat:
        (body, usage, _), _ = run_alone()
        return body, usage
    try:
        (body, usage, headers), repeated = repeats.run_once((user_id, kind, req.check_id), req.repeat, run_alone)
    except repeats.StillRunning:
        raise HTTPException(status_code=425, detail="This check is still running. Try again in a minute.")
    except repeats.Unknown:
        raise HTTPException(status_code=404, detail="There is no answer for this check number. Nothing was charged now.")
    if repeated:
        response.headers.update(headers)
        # Another check may have been charged since, so say what is left now.
        try:
            metadata = _get_clerk_user_metadata(user_id)
        except requests.RequestException:
            metadata = {}
        if metadata and usage:
            usage = _usage(_allowance(metadata))
    return body, usage


class LogText(CheckRequest):
    log_text: str


@app.post("/analyze")
def analyze_log(log: LogText, response: Response, user_id: str = Depends(verify_clerk_token)):
    """
    Analyze log text to extract IP addresses and check them against AbuseIPDB.

    Charges one check at the end, and only when at least one address came back
    with data. No addresses, a timeout or failed lookups cost nothing.

    Args:
        log: Request body containing log_text and the fields of CheckRequest
        
    Returns:
        List of IP analysis results with ip, risk_score, reports (in the last 90
        days, None when unknown) and country. When a check was charged, the
        X-Usage header holds what is left, as JSON. The X-Addresses header holds
        how many public IPv4 addresses the log has and how many were checked.
    """
    results, usage = answer_once(
        user_id, "log", log, response, lambda: _run_log_check(log.log_text, response, user_id)
    )
    if usage:
        response.headers["X-Usage"] = json.dumps(usage)
    return results


def _run_log_check(log_text: str, response: Response, user_id: str) -> tuple[list[dict], dict | None]:
    reserved = reserve_usage(user_id)

    # Validate that ABUSE_IP_KEY is set
    if not os.getenv("ABUSE_IP_KEY"):
        raise HTTPException(
            status_code=500,
            detail="ABUSE_IP_KEY environment variable is not set"
        )
    
    # Extract IPs from log text
    found = extract_ips(log_text)
    ips = found[:MAX_IP_LOOKUPS]
    response.headers["X-Addresses"] = json.dumps({"found": len(found), "checked": len(ips)})
    
    if not ips:
        return [], None
    
    results = []
    log_lines = log_text.splitlines()
    
    # Check each IP against AbuseIPDB
    for ip in ips:
        try:
            abuse_data = check_ip_abuse(ip)
            
            # Extract data from API response
            data = abuse_data.get("data") or {}
            risk_score = data.get("abuseConfidenceScore")
            if risk_score is not None:
                results.append({
                    "ip": ip,
                    "risk_score": risk_score,
                    "reports": data.get("totalReports"),
                    "country": data.get("countryCode", "Unknown"),
                    "ai_explanation": None
                })
            else:
                # Say so: a score of 0 alone would read as "nothing reported"
                results.append({
                    "ip": ip,
                    "risk_score": 0,
                    "country": "Unknown",
                    "ai_explanation": None,
                    "error": "No data came back for this address."
                })
        except Exception as e:
            # Handle API errors gracefully
            # Still include IP in results but with error indication
            results.append({
                "ip": ip,
                "risk_score": 0,
                "country": "Unknown",
                "ai_explanation": None,
                "error": f"Failed to check IP: {str(e)}"
            })

    # Highest scores first, so the explanations go to the worst addresses
    bad = sorted((row for row in results if row["risk_score"] > 50), key=lambda row: -row["risk_score"])
    for row in bad[:MAX_IP_EXPLANATIONS]:
        matching_lines = [line for line in log_lines if row["ip"] in line]
        try:
            row["ai_explanation"] = explain_ip_activity(
                row["ip"], matching_lines, row["risk_score"], row["reports"]
            )
        except Exception as ai_error:
            row["ai_explanation"] = f"AI explanation unavailable: {str(ai_error)}"
    for row in bad[MAX_IP_EXPLANATIONS:]:
        row["ai_explanation"] = f"No AI explanation: only the {MAX_IP_EXPLANATIONS} highest scores in a log get one."

    charged = any("error" not in row for row in results)
    return results, commit_usage(user_id, reserved) if charged else None


class LocalFinding(BaseModel):
    severity: str
    title: str
    detail: str = ""
    evidence: list[str] = []


class ScanRequest(CheckRequest):
    report_text: str
    local_findings: list[LocalFinding] = []
    local_verdict: str = ""
    report_cut: bool = False  # the sender already left out the end of a long report


@app.post("/scan")
def scan_report(req: ScanRequest, response: Response, user_id: str = Depends(verify_clerk_token)):
    """
    AI second opinion on a remote-access scan.

    The browser already ran the free rule check and sends its findings with the
    condensed report. We look up the reputation of the public addresses the
    computer is talking to, ask the model for a plain-language verdict, and only
    then charge one check.
    """
    report = req.report_text.strip()
    if not report and not req.repeat:
        raise HTTPException(status_code=400, detail="The report is empty.")
    report_cut = req.report_cut or len(report) > MAX_SCAN_CHARS
    report = report[:MAX_SCAN_CHARS]

    opinion, usage = answer_once(
        user_id, "scan", req, response, lambda: _run_scan(report, req.local_findings, user_id, report_cut)
    )
    return {**opinion, "usage": usage}


def _run_scan(
    report: str, local_findings: list[LocalFinding], user_id: str, report_cut: bool = False
) -> tuple[dict, dict]:
    reserved = reserve_usage(user_id)

    ip_reputation = []
    addresses = extract_ips(report)
    to_check = addresses[:MAX_IP_LOOKUPS]
    if os.getenv("ABUSE_IP_KEY"):
        for ip in to_check:
            try:
                data = check_ip_abuse(ip).get("data") or {}
                if data.get("abuseConfidenceScore") is None:
                    continue  # not checked, which is not the same as a score of 0
                ip_reputation.append({
                    "ip": ip,
                    "risk_score": data["abuseConfidenceScore"],
                    "reports": data.get("totalReports"),
                    "country": data.get("countryCode") or "",
                    "owner": data.get("isp") or data.get("domain") or "",
                })
            except Exception:
                continue

    # What was not looked up is said to the visitor, so an address without a score never looks clean.
    lookups = {
        "found": len(addresses),
        "checked": len(ip_reputation),
        "failed": len(to_check) - len(ip_reputation),
        "ipv6": count_ipv6(report),
    }

    try:
        opinion = explain_scan(
            report,
            [f.model_dump() for f in local_findings[:25]],
            ip_reputation,
            coverage_text(lookups, report_cut),
        )
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"AI check failed, you were not charged: {error}")

    usage = commit_usage(user_id, reserved)
    return {
        **opinion,
        "ip_reputation": ip_reputation,
        "lookups": lookups,
        "report_cut": report_cut,
    }, usage


@app.get("/")
async def root():
    """Health check endpoint."""
    return {"message": "PacketCheck API is running"}


@app.get("/auth-check")
async def auth_check(user_id: str = Depends(verify_clerk_token)):
    """Validate bearer token and return the authenticated Clerk user ID."""
    return {"authenticated": True, "user_id": user_id}

