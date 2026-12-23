# Frontend Configuration

Required environment variables:

- `NEXT_PUBLIC_API_BASE_URL`: Backend API base URL (e.g. `https://api.packetcheck.ai`).
- `NEXT_PUBLIC_APP_URL`: Public app URL (e.g. `https://packetcheck.ai`).
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk publishable key.
- `CLERK_SECRET_KEY`: Clerk secret key.
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL`: `/sign-in`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL`: `/sign-up`
- `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`: `/app`
- `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL`: `/app`

PostHog:

- `NEXT_PUBLIC_POSTHOG_KEY`
- `NEXT_PUBLIC_POSTHOG_HOST`

Stripe (for Checkout):

- `NEXT_PUBLIC_PAYMENTS_OPEN`: the switch for payments, see "Opening payments". Closed unless it is exactly `true`.
- `STRIPE_SECRET_KEY`
- `STRIPE_PRICE_ID` (monthly Pro subscription, $5)
- `STRIPE_PACK_PRICE_ID` (one-time price, $3 for a 10-check pack)
- `PACK_CREDITS` (optional, default 10: checks added per pack; stored per purchase in `packs` in Clerk, see `backend/CONFIG.md`)
- `STRIPE_WEBHOOK_SECRET` (required for webhook verification)
- Webhook URL: `/api/webhook/stripe` (not `/api/stripe/webhook`: that older route accepts events and does nothing)
- Webhook events: `checkout.session.completed`, `checkout.session.async_payment_succeeded` (slow payments such as
  bank debit; credits are added only when Stripe says "paid"), `customer.subscription.deleted`

## Opening payments

Payments are closed until `NEXT_PUBLIC_PAYMENTS_OPEN` is `true` in Vercel. While closed there are no prices for
extra checks and no buy buttons, `/api/checkout` answers 403, and the webhook, credits, Pro and "Manage billing"
keep working. The backend on Render has no setting for this. Texts for both states: `src/lib/payments.ts`.

What real payments need, in this order. Use Stripe's live mode: products, prices, webhooks and keys from a
sandbox do not exist there.

1. **Business details.** In Stripe, activate the account: who the seller is, a bank account for payouts, a support
   address and the name on the buyer's card statement.
2. **Tax.** Find out if sales tax has to be charged and if a registration is needed (an accountant or the tax
   office can say). The checkout does not add tax today.
3. **Products and prices.** Decide the prices and the currency. Create two prices: one-time for the 10-check pack
   and monthly for Pro. The buyer sees Stripe's text next to ours, so name, amount, currency and number of checks
   must be the same in both. Ours are in `src/lib/payments.ts`, `PricingTable.tsx`, `StructuredData.tsx` and the
   button in `app/page.tsx`. The numbers that count are `PRO_MONTHLY_CHECKS` (backend) and `PACK_CREDITS`.
4. **Terms.** Decide about refunds and add it to `/legal`, which says nothing about them today.
5. **Customer portal.** Save its settings in live mode, with cancelling switched on. "Manage billing" needs it.
6. **Webhook.** Add an endpoint with the site's address + `/api/webhook/stripe` and the three events listed above.
7. **Settings in Vercel**, for Production: `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_PACK_PRICE_ID`,
   `STRIPE_WEBHOOK_SECRET`, and check `NEXT_PUBLIC_APP_URL`. Also check that the Vercel plan allows a site that sells.
8. **Test accounts.** Look in Clerk for accounts with `plan: pro` or `packs` from sandbox payments and decide what
   happens to them. They keep both, and no event from live Stripe ever ends them.
9. **Open.** Set `NEXT_PUBLIC_PAYMENTS_OPEN` to `true` and deploy again: the value is fixed when the site is built.
10. **Try it once.** Buy one pack with a real card: 10 credits have to appear in the app. Buy Pro, cancel it with
    "Manage billing", then refund both in Stripe.

To close again, remove the setting and deploy again. Running Pro subscriptions go on until they are cancelled.

## When the backend is asleep

A free Render service stops after 15 minutes without a request and needs about a minute to start. `src/lib/backend.ts`
wakes it when a signed-in visitor opens `/app` or somebody uses the sign-in form, and a check waits up to 2 minutes
for it before the report is sent. So a check that never started is never charged.

## Deployment (Render backend + Vercel frontend)

1. After deploying backend on Render, note the service URL (e.g. `https://packetcheck-mvp.onrender.com`).
2. In Vercel: Project → Settings → Environment Variables.
3. Set `NEXT_PUBLIC_API_BASE_URL` to your Render URL (e.g. `https://packetcheck-mvp.onrender.com`).
4. Redeploy the frontend (Deployments → ⋮ on latest → Redeploy, or push a commit).
