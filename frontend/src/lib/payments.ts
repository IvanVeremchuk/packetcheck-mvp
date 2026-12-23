// One switch for payments: NEXT_PUBLIC_PAYMENTS_OPEN. They are closed unless it is exactly "true". Next.js fixes
// the value when it builds, for the pages and the checkout route alike, so a change needs a new deployment.
// What is needed before opening: CONFIG.md. The webhook and the credits people have do not depend on this.
export const PAYMENTS_OPEN = process.env.NEXT_PUBLIC_PAYMENTS_OPEN === "true";

export const NOT_FOR_SALE =
  "More checks are not for sale yet. The free scanner and 3 AI checks a month are open to everyone.";
/** What the checkout route answers, also to a page that was opened before payments were closed. */
export const PAYMENTS_CLOSED = "Payments are not open yet. Nothing was charged.";

// Every sentence with a price. The plans are in components/landing/PricingTable.tsx.
export const PRICE_TEXT = PAYMENTS_OPEN
  ? {
      heading: "Pay only for extra AI checks",
      description: "Free scanner and browser check. 3 free AI checks a month, then $3 for 10 more or $5 a month for 150.",
      fact: "3 free AI checks a month, then $3 for 10 more",
      faq: "3 a month are free, then $3 for 10 more or $5 a month for 150.",
      usedUp: "A 10-check pack is $3 and never expires.",
    }
  : {
      heading: "What you get for free",
      description: "Free scanner and browser check, and 3 free AI checks a month. More checks are not for sale yet.",
      fact: "3 free AI checks a month",
      faq: "3 a month are free. More checks are not for sale yet.",
      usedUp: NOT_FOR_SALE,
    };
