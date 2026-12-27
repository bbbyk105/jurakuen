import type { CartItem } from "@/types/products";

const CART_STORAGE_KEY = "jurakuen-cart";
/** カートを空にした注文（Stripe のセッション ID）の一覧 */
const CLEARED_STORAGE_KEY = "jurakuen-cart-cleared";

/** 保存したカートを読む。壊れた商品は除く */
export function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item === "object" &&
        "product" in item &&
        "quantity" in item &&
        typeof (item as CartItem).product?.id === "number" &&
        typeof (item as CartItem).quantity === "number",
    );
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

/**
 * 支払い後にカートを空にしてよいか。支払い済みの注文につき一度だけ true を返す。
 * 完了画面はあとから開き直せるので、空にした注文を覚えておき、次に入れた商品を消さない
 */
export function claimPaidCartClear(
  session: { id: string; payment_status: string } | null,
): boolean {
  if (session?.payment_status !== "paid") return false;
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(CLEARED_STORAGE_KEY) ?? "[]",
    );
    const cleared = Array.isArray(parsed) ? parsed : [];
    if (cleared.includes(session.id)) return false;
    localStorage.setItem(
      CLEARED_STORAGE_KEY,
      JSON.stringify([...cleared, session.id].slice(-20)),
    );
    return true;
  } catch {
    return false;
  }
}
