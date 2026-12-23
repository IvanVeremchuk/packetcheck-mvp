// Same sum as _credits_bought in backend/main.py. "packs" holds one entry per pack bought, "credits" the
// packs from before that and credits given by hand, "credits_used" what the backend has charged.
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(Math.trunc(value), 0) : 0);

export function creditsLeft(meta: Record<string, unknown>) {
  const packs = meta.packs && typeof meta.packs === "object" ? Object.values(meta.packs) : [];
  const bought = packs.reduce<number>((sum, pack) => sum + count(pack), count(Number(meta.credits ?? 0)));
  return Math.max(bought - count(Number(meta.credits_used ?? 0)), 0);
}

export type ChecksLeft = { monthly_left: number; credits: number };
const FREE_MONTHLY = 3;
const PRO_MONTHLY = 150;

/** What an account has left, from its metadata. Same rules as _allowance in backend/main.py. */
export function checksLeft(meta: Record<string, unknown>): ChecksLeft {
  const thisMonth = new Date().toISOString().slice(0, 7);
  const used = meta.analyses_month === thisMonth ? Number(meta.analyses_count ?? 0) : 0;
  return { monthly_left: Math.max((meta.plan === "pro" ? PRO_MONTHLY : FREE_MONTHLY) - used, 0), credits: creditsLeft(meta) };
}

// Seconds between two looks. A check can go on for minutes after the connection broke, and is charged at its end.
const LOOKS = [1, 9, 10, 20, 20, 30, 30, 60, 60, 60];

/** After a lost connection: shows what the account has left until it changes, a reading at a time. */
export async function countAgain(
  read: () => Promise<Record<string, unknown>>,
  show: (left: ChecksLeft) => void,
  before: ChecksLeft,
  stopped: () => boolean,
  second = 1000,
) {
  for (const wait of LOOKS) {
    await new Promise((resolve) => setTimeout(resolve, wait * second));
    const meta = stopped() ? null : await read().catch(() => null); // a reading that fails is skipped
    if (stopped()) return;
    if (!meta) continue;
    const left = checksLeft(meta);
    show(left);
    if (left.monthly_left !== before.monthly_left || left.credits !== before.credits) return;
  }
}
