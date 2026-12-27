import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

import type { CartItem } from "@/types/products";
import { claimPaidCartClear, loadCart, saveCart } from "./cart-storage";

let store: Map<string, string>;

function useStorage(setItem: (key: string, value: string) => void) {
  Object.assign(globalThis, {
    window: globalThis,
    localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem },
  });
}

beforeEach(() => {
  store = new Map();
  useStorage((key, value) => store.set(key, value));
});

const items = [{ product: { id: 1, price: 100 }, quantity: 2 }] as unknown as CartItem[];
const paid = { id: "cs_1", payment_status: "paid" };

test("支払い済みの注文では、カートを一度だけ空にする", () => {
  assert.equal(claimPaidCartClear(paid), true);
  // 完了画面を開き直しても、そのあとに入れた商品は消さない
  assert.equal(claimPaidCartClear(paid), false);
  assert.equal(claimPaidCartClear({ id: "cs_2", payment_status: "paid" }), true);
  assert.equal(claimPaidCartClear(paid), false);
});

test("支払いを確かめられないときは、カートを空にしない", () => {
  assert.equal(claimPaidCartClear(null), false);
  assert.equal(claimPaidCartClear({ id: "cs_1", payment_status: "unpaid" }), false);
  // あとで支払いを確かめられたら空にする
  assert.equal(claimPaidCartClear(paid), true);
});

test("空にしたカートは、あとから読み込んでも戻らない", () => {
  saveCart(items);
  assert.deepEqual(loadCart(), items);
  saveCart([]);
  assert.deepEqual(loadCart(), []);
});

test("保存できないブラウザでは空にしない（記録できず、何度も空にしてしまうため）", () => {
  useStorage(() => {
    throw new Error("denied");
  });
  assert.equal(claimPaidCartClear(paid), false);
});
