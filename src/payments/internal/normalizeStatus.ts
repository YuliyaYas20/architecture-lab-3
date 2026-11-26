export type NormalizedPaymentStatus = "paid" | "processing" | "failed";

export function normalizePaymentStatus(
  rawStatus: unknown,
): NormalizedPaymentStatus {
  if (typeof rawStatus !== "string") {
    return "failed";
  }

  switch (rawStatus.toLowerCase()) {
    case "succeeded":
    case "paid":
      return "paid";

    case "processing":
    case "pending":
    case "requires_action":
    case "requires_capture":
      return "processing";

    case "failed":
    case "canceled":
    case "declined":
      return "failed";

    default:
      // Будь-який невідомий статус безпечно зводимо до 'failed'
      return "failed";
  }
}
