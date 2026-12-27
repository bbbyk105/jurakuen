import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

import type { CartItem } from "@/types/products";
import {
  claimPaidCartClear,
  loadCart,
  removePaidOrder,
  saveCart,
  subscribeCart,
} from "./cart-storage";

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

test("完了画面は、支払い済みの注文の分だけを、保存したカートから一度だけ引く", () => {
  const other = { product: { id: 9, price: 1 }, quantity: 1 } as unknown as CartItem;
  const order = { ...paid, metadata: { items: "1:2" } };
  saveCart([...items, other]);
  assert.equal(removePaidOrder({ ...order, payment_status: "unpaid" }), null);
  assert.deepEqual(removePaidOrder(order), [other]);
  assert.deepEqual(loadCart(), [other]);

  saveCart(items);
  assert.equal(removePaidOrder(order), null);
  assert.deepEqual(loadCart(), items);
});

test("注文の商品が分からない支払い済みの注文では、カートを空にする", () => {
  saveCart(items);
  assert.deepEqual(removePaidOrder({ ...paid, metadata: {} }), []);
  assert.deepEqual(loadCart(), []);
});

test("別のタブの変更と、「戻る」で復元された画面だけを知らせる", () => {
  const target = new EventTarget();
  Object.assign(globalThis, { window: target });
  let count = 0;
  const unsubscribe = subscribeCart(() => (count += 1));
  const fire = (type: string, props: object) => target.dispatchEvent(Object.assign(new Event(type), props));

  fire("storage", { key: "jurakuen-cart" });
  fire("storage", { key: null });
  fire("pageshow", { persisted: true });
  assert.equal(count, 3);
  fire("storage", { key: "other" });
  fire("pageshow", { persisted: false });
  assert.equal(count, 3);
  unsubscribe();
  fire("storage", { key: "jurakuen-cart" });
  assert.equal(count, 3);
});
