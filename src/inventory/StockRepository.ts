import { database } from "../database.ts";

export type ReservationItem = {
  productId: string;
  quantity: number;
};

export class StockRepository {
  find(productId: string) {
    return database.stock.get(productId);
  }

  reserve(items: readonly ReservationItem[]): void {
    for (const item of items) {
      const row = database.stock.get(item.productId);
      if (!row || row.available < item.quantity || item.quantity <= 0) {
        throw new Error(`Insufficient stock for ${item.productId}`);
      }
    }

    for (const item of items) {
      const row = database.stock.get(item.productId)!;
      database.stock.set(item.productId, {
        productId: item.productId,
        available: row.available - item.quantity,
      });
    }
  }
}
