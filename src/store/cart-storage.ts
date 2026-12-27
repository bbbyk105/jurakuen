import { parseOrderedItems, subtractOrdered } from "@/lib/ordered-items";
import type { CartItem } from "@/types/products";

const CART_STORAGE_KEY = "jurakuen-cart";
/** カートから引いた注文（Stripe のセッション ID）の一覧 */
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
 * 支払い後にカートから商品を引いてよいか。支払い済みの注文につき一度だけ true を返す。
 * 完了画面はあとから開き直せるので、引いた注文を覚えておき、次に入れた商品を消さない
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

/**
 * 支払い済みの注文の分をカートから引いて保存し、残ったカートを返す。引かないときは null。
 * 保存してあるカートを元にするので、画面が復元する前に呼ばれても、買った商品は戻らない
 */
export function removePaidOrder(
  session: {
    id: string;
    payment_status: string;
    metadata?: Record<string, string> | null;
  } | null,
): CartItem[] | null {
  if (!session || !claimPaidCartClear(session)) return null;
  const ordered = parseOrderedItems(session.metadata?.items);
  // 注文の商品が分からないときは、全部を注文したものとして空にする
  const rest = ordered ? subtractOrdered(loadCart(), ordered) : [];
  saveCart(rest);
  return rest;
}

/**
 * 別のタブでカートが変わったら知らせる。ブラウザの「戻る」で前の画面がそのまま復元されたときも、
 * そのあいだの変更は届いていないので知らせる。戻り値は解除
 */
export function subscribeCart(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // key が null なのは、保存した内容が全部消されたとき
    if (event.key === CART_STORAGE_KEY || event.key === null) onChange();
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", onPageShow);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onPageShow);
  };
}
