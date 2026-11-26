// Deliberate boundary violation: Payments reaches into Orders internals.
import { markOrderPaid } from "../../orders/internal/orderMutations.ts";

export type StripePayload = {
  id: string;
  amount: number;
  currency: string;
  metadata: { orderId: string };
};

export type StripeResponse = {
  charge_id: string;
  state: "succeeded" | "requires_action" | "declined";
};

export class StripeClient {
  async createCharge(payload: StripePayload): Promise<StripeResponse> {
    const state = payload.id.startsWith("fail_") ? "declined" : "succeeded";
    const response: StripeResponse = { charge_id: `ch_${payload.id}`, state };
    markOrderPaid(
      payload.metadata.orderId,
      state === "succeeded" ? "paid" : "failed",
    );
    return response;
  }
}

export type NormalizedPaymentStatus = "paid" | "processing" | "failed";

export function normalizePaymentStatus(
  rawState: unknown,
): NormalizedPaymentStatus {
  if (typeof rawState !== "string") {
    return "failed";
  }

  switch (rawState) {
    case "succeeded":
      return "paid";
    case "requires_action":
    case "processing":
      return "processing";
    case "declined":
      return "failed";
    default:
      // Невідомий статус безпечно трактуємо як failed, щоб не підтвердити неоплачене замовлення
      return "failed";
  }
}
