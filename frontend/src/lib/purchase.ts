import { createHash } from "node:crypto";

// What a finished checkout gives the buyer, decided only from what Stripe says about the payment.
type Session = { payment_status?: string | null; metadata?: { kind?: string | null; clerkUserId?: string | null } | null };

// With slow methods such as bank debit, "completed" arrives while the payment is still "unpaid".
// Stripe sends the second event when the money has come in.
const CHECKOUT_EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];

/** "pack" adds credits, "pro" switches the plan, null means nothing (yet). */
export function purchaseFrom(eventType: string, session: Session): "pack" | "pro" | null {
  if (!CHECKOUT_EVENTS.includes(eventType)) return null;
  if (session.metadata?.kind === "pack") return session.payment_status === "paid" ? "pack" : null;
  // A subscription can start with nothing to pay, for example a trial.
  return session.payment_status === "paid" || session.payment_status === "no_payment_required" ? "pro" : null;
}

type Metadata = Record<string, unknown>;
type Buyer = Session & { id: string; client_reference_id?: string | null };
/** The part of Clerk's user API that a purchase needs. */
type Accounts = {
  getUser(id: string): Promise<{ privateMetadata?: Metadata | null }>;
  updateUserMetadata(id: string, change: { publicMetadata: Metadata }): Promise<unknown>;
};

/** The name a pack is stored under: always the same for one checkout, and it does not show Stripe's id. */
export const packKey = (sessionId: string) => createHash("sha256").update(sessionId).digest("hex").slice(0, 12);

/**
 * Gives the buyer what a paid checkout is for. Returns the account id, or null when there is nothing to give.
 *
 * Each pack is stored under its own key, and Clerk merges keys. So nothing is read, added up and written
 * back: two packs paid at the same moment cannot overwrite each other, and an event that arrives twice
 * writes the same key with the same value again.
 */
export async function deliver(eventType: string, session: Buyer, accounts: Accounts, packCredits: number) {
  const purchase = purchaseFrom(eventType, session);
  const userId = session.client_reference_id ?? session.metadata?.clerkUserId ?? null;
  if (!purchase || !userId) return null;

  if (purchase === "pro") {
    await accounts.updateUserMetadata(userId, { publicMetadata: { plan: "pro" } });
    return userId;
  }
  // Packs from before "packs" existed are part of the "credits" total, and their checkouts are listed here.
  const { privateMetadata } = await accounts.getUser(userId);
  const old = privateMetadata?.credited_sessions;
  if (!(Array.isArray(old) && old.includes(session.id))) {
    await accounts.updateUserMetadata(userId, { publicMetadata: { packs: { [packKey(session.id)]: packCredits } } });
  }
  return userId;
}
