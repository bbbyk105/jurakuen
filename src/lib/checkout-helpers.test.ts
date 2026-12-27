import assert from "node:assert/strict";
import test from "node:test";

import type { CartItem } from "@/types/products";
import { checkoutErrorMessage } from "./checkout-error";
import { encodeOrderedItems, parseOrderedItems, subtractOrdered } from "./ordered-items";
import { paymentState } from "./payment-state";

const cart = [
  { product: { id: 1, name: "抹茶" }, quantity: 3 },
  { product: { id: 2, name: "煎茶" }, quantity: 1 },
  { product: { id: 3, name: "ほうじ茶" }, quantity: 1 },
] as unknown as CartItem[];
const summary = (items: CartItem[]) => items.map((i) => [i.product.id, i.quantity]);

test("注文した分だけをカートから引き、注文に無い商品は残す", () => {
  const ordered = parseOrderedItems(encodeOrderedItems([{ id: 1, quantity: 2 }, { id: 2, quantity: 1 }]));
  assert.deepEqual(summary(subtractOrdered(cart, ordered!)), [[1, 1], [3, 1]]);
});

test("注文の商品が読めなければ null", () => {
  for (const text of [undefined, "", "1", "1:x", "1:2,"]) assert.equal(parseOrderedItems(text), null);
});

test("長すぎる注文は metadata に入れない（決済の作成を失敗させない）", () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ id: i + 100, quantity: 1 }));
  assert.equal(encodeOrderedItems(many), "");
});

test("支払い済み・入金待ち・確認できない、を分ける", () => {
  assert.equal(paymentState({ status: "complete", payment_status: "paid" }), "paid");
  assert.equal(paymentState({ status: "complete", payment_status: "unpaid" }), "pending");
  assert.equal(paymentState({ status: "open", payment_status: "unpaid" }), "unconfirmed");
  assert.equal(paymentState({ status: "expired", payment_status: "unpaid" }), "unconfirmed");
  assert.equal(paymentState({ payment_status: "unpaid" }), "unconfirmed");
});

test("買えない商品がカートにあれば、その名前を出す", () => {
  assert.equal(checkoutErrorMessage({ error: "購入できません", productId: 2 }, cart, "失敗"), "購入できません\n煎茶");
  assert.equal(checkoutErrorMessage({ error: "購入できません" }, cart, "失敗"), "購入できません");
  assert.equal(checkoutErrorMessage({}, cart, "失敗"), "失敗");
});
