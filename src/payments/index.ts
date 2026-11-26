import { StripeClient } from "./internal/StripeClient.ts";
import {
  normalizePaymentStatus,
  type NormalizedPaymentStatus,
} from "./internal/normalizeStatus.ts";

export { normalizePaymentStatus, type NormalizedPaymentStatus };

export type AuthorizePaymentRequest = {
  orderId: string;
  paymentToken: string;
  amount: number;
  currency: string;
};

export type AuthorizePaymentResult = {
  status: NormalizedPaymentStatus;
  transactionId: string;
};

export class PaymentService {
  private readonly stripe: StripeClient;

  constructor(stripe = new StripeClient()) {
    this.stripe = stripe;
  }

  async authorizePayment(
    request: AuthorizePaymentRequest,
  ): Promise<AuthorizePaymentResult> {
    const response = await this.stripe.createCharge({
      id: request.paymentToken,
      amount: Math.round(request.amount * 100),
      currency: request.currency,
      metadata: { orderId: request.orderId },
    });

    return {
      status: normalizePaymentStatus(response.state),
      transactionId: response.charge_id,
    };
  }
}
