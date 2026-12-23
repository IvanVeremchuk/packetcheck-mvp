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

/**
 * After a lost connection: reads the account again until the lost check shows up in it, for at most five
 * minutes. "show" gets every reading. Stops when "stopped" says so. A reading that fails is skipped.
 */
export async function countAgain(
  before: ChecksLeft,
  read: () => Promise<Record<string, unknown>>,
  show: (left: ChecksLeft) => void,
  stopped: () => boolean,
  second = 1000,
) {
  for (const wait of LOOKS) {
    await new Promise((resolve) => setTimeout(resolve, wait * second));
    if (stopped()) return;
    let left: ChecksLeft;
    try {
      left = checksLeft(await read());
    } catch {
      continue;
    }
    if (stopped()) return;
    show(left);
    if (left.monthly_left !== before.monthly_left || left.credits !== before.credits) return;
  }
}
