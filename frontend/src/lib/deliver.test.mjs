// Signed test events against a fake account service. Nothing here calls Stripe or Clerk.
import assert from "node:assert/strict";
import { test } from "node:test";
import Stripe from "stripe";
import { creditsLeft } from "./credits.ts";
import { deliver, packKey } from "./purchase.ts";

const stripe = new Stripe("sk_test_placeholder");
const SECRET = "whsec_test";
const DONE = "checkout.session.completed";
const PAID_LATER = "checkout.session.async_payment_succeeded";
const later = () => new Promise((resolve) => setTimeout(resolve, 5));

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Like Clerk's documentation says: objects inside objects are merged too. */
function merge(target, change) {
  for (const [key, value] of Object.entries(change)) {
    if (isObject(value)) target[key] = merge(isObject(target[key]) ? target[key] : {}, value);
    else target[key] = value;
  }
  return target;
}

/** Answers slowly, so everything sent together has read the account before anything is written. */
function fakeAccounts(publicMetadata = {}, privateMetadata = {}) {
  const user = { publicMetadata, privateMetadata };
  return {
    user,
    failNextWrite: false,
    async getUser() {
      const copy = structuredClone(user);
      await later();
      return copy;
    },
    async updateUserMetadata(id, change) {
      await later();
      if (this.failNextWrite) {
        this.failNextWrite = false;
        throw new Error("account service is down");
      }
      merge(user, change);
    },
  };
}

function send(accounts, type, id, { kind = "pack", payment_status = "paid" } = {}) {
  const body = JSON.stringify({
    id: `evt_${id}`, object: "event", type,
    data: { object: { id, object: "checkout.session", client_reference_id: "user_1", metadata: { kind }, payment_status } },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
  const event = stripe.webhooks.constructEvent(body, signature, SECRET);
  return deliver(event.type, event.data.object, accounts, 10);
}

const left = (accounts) => creditsLeft(accounts.user.publicMetadata);

test("two packs paid at the same instant both count", async () => {
  const accounts = fakeAccounts({ credits: 10, credits_used: 2 });
  await Promise.all([send(accounts, DONE, "cs_1"), send(accounts, DONE, "cs_2")]);
  assert.equal(left(accounts), 28);
});

test("the same event twice counts once, together or one after the other", async () => {
  const accounts = fakeAccounts();
  await Promise.all([send(accounts, DONE, "cs_1"), send(accounts, DONE, "cs_1")]);
  await send(accounts, DONE, "cs_1");
  await send(accounts, PAID_LATER, "cs_1");
  assert.equal(left(accounts), 10);
});

test("many packs, each event delivered twice, all at once", async () => {
  const accounts = fakeAccounts();
  const ids = Array.from({ length: 30 }, (_, n) => `cs_${n}`);
  await Promise.all([...ids, ...ids].map((id) => send(accounts, DONE, id)));
  assert.equal(left(accounts), 300);
});

test("a checkout already counted in the old total is not counted again", async () => {
  const accounts = fakeAccounts({ credits: 10 }, { credited_sessions: ["cs_old"] });
  await send(accounts, DONE, "cs_old");
  assert.equal(left(accounts), 10);
  await send(accounts, DONE, "cs_new");
  assert.equal(left(accounts), 20);
});

test("when saving fails, the event sent again still counts once", async () => {
  const accounts = fakeAccounts();
  accounts.failNextWrite = true;
  await assert.rejects(send(accounts, DONE, "cs_1"));
  assert.equal(left(accounts), 0);
  await send(accounts, DONE, "cs_1");
  assert.equal(left(accounts), 10);
});

test("a pack changes nothing else in the account", async () => {
  const accounts = fakeAccounts({ plan: "pro", credits: 5, credits_used: 1, analyses_count: 3 });
  await send(accounts, DONE, "cs_1");
  assert.deepEqual(accounts.user.publicMetadata, {
    plan: "pro", credits: 5, credits_used: 1, analyses_count: 3, packs: { [packKey("cs_1")]: 10 },
  });
});

test("an unpaid pack gives nothing until it is paid, and Pro gives no credits", async () => {
  const accounts = fakeAccounts();
  assert.equal(await send(accounts, DONE, "cs_1", { payment_status: "unpaid" }), null);
  assert.deepEqual(accounts.user.publicMetadata, {});
  assert.equal(await send(accounts, PAID_LATER, "cs_1"), "user_1");
  await send(accounts, DONE, "cs_2", { kind: "pro" });
  assert.equal(left(accounts), 10);
  assert.equal(accounts.user.publicMetadata.plan, "pro");
});

test("odd values in an account count as nothing", () => {
  assert.equal(creditsLeft({}), 0);
  assert.equal(creditsLeft({ packs: null, credits: 5 }), 5);
  assert.equal(creditsLeft({ packs: { a: 10, b: null, c: "10", d: -10, e: true } }), 10);
  assert.equal(creditsLeft({ packs: { a: 10 }, credits_used: 12 }), 0);
});
