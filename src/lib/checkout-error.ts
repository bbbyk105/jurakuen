import type { CartItem } from "@/types/products";

/** 決済を始められなかったときの文。原因の商品が分かれば、その名前も出す */
export function checkoutErrorMessage(
  data: { error?: string; productId?: number },
  cartItems: CartItem[],
  fallback: string,
): string {
  const message = data.error || fallback;
  const name = cartItems.find((item) => item.product.id === data.productId)
    ?.product.name;
  return name ? `${message}\n${name}` : message;
}
