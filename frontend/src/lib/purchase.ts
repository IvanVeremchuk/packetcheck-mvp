// What a finished checkout gives the buyer, decided only from what Stripe says about the payment.
type Session = { payment_status?: string | null; metadata?: { kind?: string | null } | null };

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
