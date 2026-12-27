import type { CartItem } from "@/types/products";

export type OrderedItem = { id: number; quantity: number };

/** Stripe の metadata の値は 500 文字まで */
const MAX_LENGTH = 500;

/** 注文した商品を metadata に入れる形（"商品ID:数量,..."）にする。長すぎれば入れない（空文字） */
export function encodeOrderedItems(items: OrderedItem[]): string {
  const text = items.map((item) => `${item.id}:${item.quantity}`).join(",");
  return text.length <= MAX_LENGTH ? text : "";
}

/** metadata から注文した商品を読む。無い・読めないときは null */
export function parseOrderedItems(text: string | undefined): OrderedItem[] | null {
  if (!text || !/^\d+:\d+(,\d+:\d+)*$/.test(text)) return null;
  return text.split(",").map((pair) => {
    const [id, quantity] = pair.split(":").map(Number);
    return { id, quantity };
  });
}

/** カートから、注文した分だけを引く */
export function subtractOrdered(cart: CartItem[], ordered: OrderedItem[]): CartItem[] {
  return cart.flatMap((item) => {
    const bought = ordered
      .filter((o) => o.id === item.product.id)
      .reduce((sum, o) => sum + o.quantity, 0);
    const quantity = item.quantity - bought;
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
}
