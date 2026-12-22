// Same sum as _credits_bought in backend/main.py. "packs" holds one entry per pack bought, "credits" the
// packs from before that and credits given by hand, "credits_used" what the backend has charged.
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(Math.trunc(value), 0) : 0);

export function creditsLeft(meta: Record<string, unknown>) {
  const packs = meta.packs && typeof meta.packs === "object" ? Object.values(meta.packs) : [];
  const bought = packs.reduce<number>((sum, pack) => sum + count(pack), count(Number(meta.credits ?? 0)));
  return Math.max(bought - count(Number(meta.credits_used ?? 0)), 0);
}
