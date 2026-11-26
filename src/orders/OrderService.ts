import { database } from "../database.ts";
import type { CartLine } from "../shared/calculateTotal.ts";
import { StockRepository } from "../inventory/StockRepository.ts";
import {
  PaymentService,
  type AuthorizePaymentRequest,
} from "../payments/index.ts";

export class OrderService {
  private readonly stock: StockRepository;
  private readonly payments: PaymentService;

  constructor(stock = new StockRepository(), payments = new PaymentService()) {
    this.stock = stock;
    this.payments = payments;
  }

  async placeOrder(
    orderId: string,
    lines: readonly CartLine[],
    total: number,
    paymentRequest: Omit<AuthorizePaymentRequest, "orderId" | "amount">,
  ) {
    this.stock.reserve(
      lines.map((line) => ({
        productId: line.productId,
        quantity: line.quantity,
      })),
    );

    database.orders.set(orderId, { id: orderId, status: "created", total });

    const paymentResult = await this.payments.authorizePayment({
      orderId,
      amount: total,
      paymentToken: paymentRequest.paymentToken,
      currency: paymentRequest.currency,
    });

    const order = database.orders.get(orderId)!;
    order.paymentStatus = paymentResult.status;
    order.status =
      paymentResult.status === "paid" ? "confirmed" : "payment_pending";

    return { ...order };
  }
}
