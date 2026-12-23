# Backend Configuration

Required environment variables:

- `ABUSE_IP_KEY`: AbuseIPDB API key.
- `OPENROUTER_API_KEY`: OpenRouter API key.
- `OPENROUTER_MODEL`: Optional model override. Default: `anthropic/claude-haiku-5.5`.
- `OPENROUTER_FALLBACK_MODEL`: Optional. Used when the main model errors or gives an empty or unreadable
  answer. Default: `openai/gpt-4o-mini`. Failed attempts are printed to the server log as
  `AI attempt failed: ...`.
- `CLERK_ISSUER`: Clerk token issuer URL used to verify JWTs.

Optional auth environment variables:
- `CLERK_JWKS_URL`: Override JWKS URL (default: `<CLERK_ISSUER>/.well-known/jwks.json`).
- `CLERK_AUDIENCE`: JWT audience claim to enforce if your token template sets an audience.
- `CLERK_SECRET_KEY`: Required for free-tier usage limits. Used to fetch/update user metadata via Clerk API.

Usage limits (optional):
- `FREE_MONTHLY_CHECKS`: AI checks included per month on the free plan. Default: 3.
- `PRO_MONTHLY_CHECKS`: AI checks per month on Pro (fair use). Default: 150.

Usage counters, kept in each user's Clerk public metadata:
- `analyses_month`, `analyses_count`: checks used from the monthly allowance. Written by this backend.
- `packs`: one entry for each pack bought, for example `{"3f9a1c07be52": 10}`. Written by the Stripe webhook in
  the frontend. The name comes from the Stripe checkout, so two packs paid at once are two entries, and an event
  that arrives twice changes nothing.
- `credits`: packs bought before `packs` existed, and credits given by hand.
- `credits_used`: credits spent. Written by this backend. What is left is
  `credits` + all `packs` - `credits_used`.
- `plan`: `free` or `pro`. Written by the Stripe webhook.

The site adds this up too, in `frontend/src/lib/credits.ts`. When this changes, deploy the backend first:
an older backend does not count `packs`.

Each counter has one writer, so a purchase made while a check is running is never lost. To give someone
credits by hand, raise `credits`.

One check at a time: an account can have one check running, log or scan. A second one gets 409. This is
kept in the memory of one server process, so run the backend as a single process (one worker, one
instance). With more, each would allow one check, and checks sent at once could share a charge again; that
would need a lock they all share, such as Redis.

One number, one charge: the page sends a random `check_id` with each check. The same number from the same account
is run and charged once; a repeat waits for the first run or gets its answer again (`repeats.py`). Charged
answers are kept for 10 minutes, in the memory of this process only. A restart forgets them: a check it stops was
not charged and can be sent again, but one that was charged just before has no answer left, and sending it again
is a new check. `GET /` says `repeat_minutes`, so the site promises this only when the backend can do it.

Endpoints:
- `POST /analyze`: IP reputation for a server log. Looks up the first 12 public IPv4 addresses
  (`MAX_IP_LOOKUPS`) and explains the 3 highest scores over 50 with AI (`MAX_IP_EXPLANATIONS`), both in
  `main.py`; the site repeats these numbers from `frontend/src/lib/checks.ts`. Charges one check only when at
  least one lookup succeeded.
- `POST /scan`: AI second opinion on a remote-access scan report. Body: `report_text`, `local_findings`,
  `local_verdict`, `report_cut` (true when the sender left out the end of a long report). Looks up the first 12
  public IPv4 addresses. `lookups` in the answer says how many were found, checked and failed, and how many
  public IPv6 addresses were not looked up. Charges one check only on success.
