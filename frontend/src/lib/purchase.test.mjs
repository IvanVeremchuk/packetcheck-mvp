// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { purchaseFrom } from "./purchase.ts";

const DONE = "checkout.session.completed";
const PAID_LATER = "checkout.session.async_payment_succeeded";
const pack = (payment_status) => ({ payment_status, metadata: { kind: "pack" } });
const pro = (payment_status) => ({ payment_status, metadata: { kind: "pro" } });

test("a paid pack gives credits, straight away or later", () => {
  assert.equal(purchaseFrom(DONE, pack("paid")), "pack");
  assert.equal(purchaseFrom(PAID_LATER, pack("paid")), "pack");
});

test("a pack that is not paid gives nothing", () => {
  for (const status of ["unpaid", "no_payment_required", undefined, null]) {
    assert.equal(purchaseFrom(DONE, pack(status)), null);
  }
});

test("Pro starts when paid or when there is nothing to pay, not while unpaid", () => {
  assert.equal(purchaseFrom(DONE, pro("paid")), "pro");
  assert.equal(purchaseFrom(DONE, pro("no_payment_required")), "pro");
  assert.equal(purchaseFrom(DONE, pro("unpaid")), null);
  assert.equal(purchaseFrom(PAID_LATER, pro("paid")), "pro");
});

test("other events give nothing", () => {
  for (const type of ["checkout.session.async_payment_failed", "checkout.session.expired", "invoice.paid"]) {
    assert.equal(purchaseFrom(type, pack("paid")), null);
  }
});
