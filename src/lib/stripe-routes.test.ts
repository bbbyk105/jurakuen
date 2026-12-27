import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";
import { NextRequest } from "next/server";
import Stripe from "stripe";

import { GET as getCheckout, POST as postCheckout } from "@/app/api/checkout/route";
import { GET as getReceiptStatus, POST as postReceipt } from "@/app/api/send-receipt/route";

// Stripe へは通信しない。どのクライアントから呼ばれても受けられるよう、共通のプロトタイプを差し替える
process.env.STRIPE_SECRET_KEY = "sk_test_123";
type Sessions = Stripe["checkout"]["sessions"];
const sessions = Object.getPrototypeOf(new Stripe("sk_test_123").checkout.sessions) as Sessions;

type Client = { getApiField(name: string): unknown };
const versionOf = (self: unknown) => (self as { _stripe: Client })._stripe.getApiField("version");

beforeEach(() => {
  mock.restoreAll();
  mock.method(console, "error", () => {});
});

test("領収書の状態の確認は、Stripe のエラーの中身を返さない", async () => {
  const inner = "No such checkout.session: cs_test_x; internal detail";
  mock.method(sessions, "retrieve", async () => {
    throw new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", message: inner });
  });
  const res = await getReceiptStatus(
    new NextRequest("https://shop.example.com/api/send-receipt?session_id=cs_test_abcdefgh"),
  );
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.stripeErrorType, "StripeInvalidRequestError");
  assert.equal(body.error, "領収書の状態を確認できませんでした");
});

for (const [locale, currency, unitAmount, shipping, country] of [
  ["ja", "jpy", (price: number) => Math.round(price * 1.1), 660, "JP"],
  ["en", "usd", (price: number) => Math.round(price * 100), 1500, "US"],
] as const) {
  test(`決済の作成: ${locale} の通貨・金額・送料と API の版`, async () => {
    const { products } = await import(`@/data/locales/${locale}`);
    const product = products.find((p: { availableForPurchase?: boolean }) => p.availableForPurchase !== false);
    let version: unknown;
    const create = mock.method(sessions, "create", async function (this: unknown) {
      version = versionOf(this);
      return { url: "https://checkout.example.com/x" };
    });
    const res = await postCheckout(
      new NextRequest("https://shop.example.com/api/checkout", {
        method: "POST",
        headers: { referer: `https://shop.example.com/${locale}/cart` },
        body: JSON.stringify({ items: [{ id: product.id, quantity: 2 }] }),
      }),
    );
    assert.deepEqual([res.status, await res.json()], [200, { url: "https://checkout.example.com/x" }]);
    const params = create.mock.calls[0].arguments[0] as unknown as Stripe.Checkout.SessionCreateParams;
    const line = params.line_items![0];
    assert.equal(line.quantity, 2);
    assert.equal(line.price_data!.currency, currency);
    assert.equal(line.price_data!.unit_amount, unitAmount(product.price));
    assert.equal(params.shipping_options![0].shipping_rate_data!.fixed_amount!.amount, shipping);
    assert.deepEqual(params.shipping_address_collection!.allowed_countries, [country]);
    // 完了画面で、注文した分だけをカートから引くのに使う
    assert.equal(params.metadata!.items, `${product.id}:2`);
    assert.equal(version, "2025-08-27.basil");
  });
}

test("決済の確認: 必要な項目だけを返す", async () => {
  let version: unknown;
  mock.method(sessions, "retrieve", async function (this: unknown) {
    version = versionOf(this);
    return {
      id: "cs_test_abcdefgh",
      payment_status: "paid",
      amount_total: 1000,
      currency: "jpy",
      customer_details: { email: "a@example.com", name: "A", phone: "000" },
      metadata: { locale: "ja" },
    };
  });
  const res = await getCheckout(
    new NextRequest("https://shop.example.com/api/checkout?session_id=cs_test_abcdefgh"),
  );
  assert.deepEqual(await res.json(), {
    session: {
      id: "cs_test_abcdefgh",
      payment_status: "paid",
      amount_total: 1000,
      currency: "jpy",
      customer_details: { email: "a@example.com", name: "A" },
      metadata: { locale: "ja" },
    },
  });
  assert.equal(version, "2025-08-27.basil");
});

// 決済の画面には決まった文だけを返し、例外の中身はサーバーのログにだけ残す
const INNER = "internal detail sk_test_xxx";
const stripeError = () =>
  new Stripe.errors.StripeInvalidRequestError({
    type: "invalid_request_error",
    code: "resource_missing",
    message: INNER,
  });

for (const [locale, id, expected] of [
  ["ja", null, "決済画面を開けませんでした。時間をおいて、もう一度お試しください。"],
  ["en", null, "We couldn't open the checkout page. Please try again later."],
  ["ja", 999999, "カートの中に、購入できない商品があります。カートの内容を確認してください。"],
  ["en", 999999, "Your cart contains an item that is unavailable. Please check your cart."],
] as const) {
  for (const [kind, error, status] of [
    ["Stripe", stripeError, 400],
    ["内部", () => new Error(INNER), 500],
  ] as const) {
    if (id && kind === "内部") continue;
    test(`決済の作成: ${id ? "無い商品" : `${kind}のエラー`}の中身を返さない（${locale}）`, async () => {
      const { products } = await import(`@/data/locales/${locale}`);
      const product = products.find((p: { availableForPurchase?: boolean }) => p.availableForPurchase !== false);
      mock.method(sessions, "create", async () => {
        throw error();
      });
      const res = await postCheckout(
        new NextRequest("https://shop.example.com/api/checkout", {
          method: "POST",
          headers: { referer: `https://shop.example.com/${locale}/cart` },
          body: JSON.stringify({ items: [{ id: id ?? product.id, quantity: 1 }] }),
        }),
      );
      assert.equal(res.status, status);
      assert.deepEqual(await res.json(), id ? { error: expected, productId: id } : { error: expected });
      const logged = (console.error as unknown as { mock: { callCount(): number } }).mock.callCount();
      assert.equal(logged, 1);
    });
  }
}

for (const [kind, error, status] of [
  ["Stripe", stripeError, 400],
  ["内部", () => new Error(INNER), 500],
] as const) {
  test(`決済の確認: ${kind}のエラーの中身を返さない`, async () => {
    mock.method(sessions, "retrieve", async () => {
      throw error();
    });
    const res = await getCheckout(
      new NextRequest("https://shop.example.com/api/checkout?session_id=cs_test_abcdefgh"),
    );
    assert.equal(res.status, status);
    assert.deepEqual(await res.json(), { error: "注文の情報を取得できませんでした" });
  });
}

test("決済の確認: 入金待ちを見分けるため、セッションの状態も返す", async () => {
  mock.method(sessions, "retrieve", async () => ({
    id: "cs_test_abcdefgh",
    status: "complete",
    payment_status: "unpaid",
  }));
  const res = await getCheckout(
    new NextRequest("https://shop.example.com/api/checkout?session_id=cs_test_abcdefgh"),
  );
  assert.equal((await res.json()).session.status, "complete");
});

for (const [locale, emptyCart, noSession, receiptFailed, notPaid] of [
  ["ja", "カートが空です", "注文の情報を取得できませんでした", "領収書を送信できませんでした。時間をおいて、もう一度お試しください。", "お支払いを確認できていません"],
  ["en", "Your cart is empty.", "We couldn't load your order details.", "We couldn't send your receipt. Please try again later.", "We haven't confirmed your payment yet."],
] as const) {
  const headers = { referer: `https://shop.example.com/${locale}/success` };
  const receipt = () =>
    postReceipt(
      new NextRequest("https://shop.example.com/api/send-receipt", {
        method: "POST",
        headers,
        body: JSON.stringify({ sessionId: "cs_test_abcdefgh" }),
      }),
    );

  test(`空のカートと session_id 無しの文は、画面の言語で返す（${locale}）`, async () => {
    const empty = await postCheckout(
      new NextRequest("https://shop.example.com/api/checkout", { method: "POST", headers, body: '{"items":[]}' }),
    );
    assert.equal(empty.status, 400);
    assert.deepEqual(await empty.json(), { error: emptyCart });
    const missing = await getCheckout(new NextRequest("https://shop.example.com/api/checkout", { headers }));
    assert.equal(missing.status, 400);
    assert.deepEqual(await missing.json(), { error: noSession });
  });

  for (const [kind, error, status] of [
    ["Stripe", stripeError, 400],
    ["内部", () => new Error(INNER), 500],
  ] as const) {
    test(`領収書の再送: ${kind}のエラーの中身を返さない（${locale}）`, async () => {
      mock.method(sessions, "retrieve", async () => {
        throw error();
      });
      const res = await receipt();
      assert.equal(res.status, status);
      assert.deepEqual(await res.json(), { error: receiptFailed });
    });
  }

  test(`領収書の再送: 未払いの文は、画面の言語で返す（${locale}）`, async () => {
    mock.method(console, "info", () => {});
    mock.method(sessions, "retrieve", async () => ({ id: "cs_test_abcdefgh", payment_status: "unpaid" }));
    const res = await receipt();
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: notPaid });
  });
}
