import test from "node:test";
import assert from "node:assert/strict";
import { normalizePaymentStatus } from "../src/payments/index.ts";

test("maps succeeded to paid", () => {
  assert.equal(normalizePaymentStatus("succeeded"), "paid");
});

test("maps requires_action to processing", () => {
  assert.equal(normalizePaymentStatus("requires_action"), "processing");
});

test("maps declined to failed", () => {
  assert.equal(normalizePaymentStatus("declined"), "failed");
});

test("maps unknown status to failed safely", () => {
  assert.equal(normalizePaymentStatus("unexpected_provider_state"), "failed");
  assert.equal(normalizePaymentStatus(undefined), "failed");
});
