import test from "node:test";
import assert from "node:assert/strict";
import { CheckoutController } from "../src/checkout/CheckoutController.ts";
import { database, resetDatabase } from "../src/database.ts";
import { auditLog } from "../src/config.ts";
import { calculateTotal, type CartLine } from "../src/shared/calculateTotal.ts";

test.beforeEach(() => {
  resetDatabase();
  auditLog.length = 0;
  database.stock.set("book", { productId: "book", available: 5 });
  database.stock.set("pen", { productId: "pen", available: 1 });
});

test("out-of-stock prevents partial stock reservation", async () => {
  await assert.rejects(
    () =>
      new CheckoutController().checkout({
        orderId: "order-atomic",
        paymentToken: "tok_valid",
        currency: "UAH",
        lines: [
          { productId: "book", unitPrice: 100, quantity: 2 },
          { productId: "pen", unitPrice: 20, quantity: 5 },
        ],
      }),
    /Insufficient stock/,
  );

  assert.equal(database.stock.get("book")?.available, 5);
  assert.equal(database.stock.get("pen")?.available, 1);
});

test("calculateTotal is pure, deterministic and does not mutate input lines", () => {
  const lines: CartLine[] = [
    { productId: "book", unitPrice: 100, quantity: 2 },
    { productId: "pen", unitPrice: 50, quantity: 1 },
  ];
  const snapshot = structuredClone(lines);

  const total1 = calculateTotal(lines, { taxRate: 0.2, discountPercent: 10 });
  const total2 = calculateTotal(lines, { taxRate: 0.2, discountPercent: 10 });

  assert.equal(total1, 270);
  assert.equal(total1, total2);
  assert.deepEqual(lines, snapshot);
  assert.equal(auditLog.length, 0);
});

test("checkout supports processing payment status without breaking public API", async () => {
  const response = await new CheckoutController().checkout({
    orderId: "order-proc",
    paymentToken: "proc_3ds",
    currency: "UAH",
    lines: [{ productId: "book", unitPrice: 100, quantity: 1 }],
  });

  assert.deepEqual(response, {
    orderId: "order-proc",
    status: "payment_pending",
    total: 120,
    paymentStatus: "processing",
  });
});
