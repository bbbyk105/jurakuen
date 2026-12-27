/**
 * 完了画面に出す支払いの状態。
 * paid: 支払い済み / pending: 注文は済み、入金待ち（コンビニ払いなど） / unconfirmed: 支払いを確認できない
 */
export type PaymentState = "paid" | "pending" | "unconfirmed";

export function paymentState(session: {
  status?: string | null;
  payment_status: string;
}): PaymentState {
  if (session.payment_status === "paid") return "paid";
  if (session.payment_status === "unpaid" && session.status === "complete") {
    return "pending";
  }
  return "unconfirmed";
}
