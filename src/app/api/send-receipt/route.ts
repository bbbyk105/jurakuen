import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";

import {
  deliverCustomerReceipt,
  getCustomerReceiptStatus,
  OrderEmailInProgressError,
} from "@/lib/order-email/deliver";
import { receiptNumberFor } from "@/lib/order-email/templates";
import { inferLocaleFromReferer } from "@/lib/request-locale";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// 画面に返す文。例外の中身は返さず、サーバーのログにだけ残す
const MESSAGES = {
  ja: {
    notPaid: "お支払いを確認できていません",
    noEmail: "メールアドレスが見つかりません",
    inProgress:
      "領収書を送信中です。しばらくしてからもう一度お試しください。",
    failed:
      "領収書を送信できませんでした。時間をおいて、もう一度お試しください。",
  },
  en: {
    notPaid: "We haven't confirmed your payment yet.",
    noEmail: "We couldn't find your email address.",
    inProgress: "Your receipt is being sent. Please try again in a moment.",
    failed: "We couldn't send your receipt. Please try again later.",
  },
} as const;

function sessionIdFrom(req: NextRequest): string | null {
  return req.nextUrl.searchParams.get("session_id");
}

export async function GET(req: NextRequest) {
  const sessionId = sessionIdFrom(req);
  if (!sessionId) {
    return NextResponse.json({ error: "session_id が必要です" }, { status: 400 });
  }

  try {
    const status = await getCustomerReceiptStatus(sessionId);
    return NextResponse.json(status);
  } catch (error: unknown) {
    console.error("[send-receipt] status failed", errorSummary(error));
    if (error instanceof Stripe.errors.StripeError) {
      return NextResponse.json(
        { error: "領収書の状態を確認できませんでした", stripeErrorType: error.type },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "領収書の状態を確認できませんでした" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const messages = MESSAGES[inferLocaleFromReferer(req)];
  try {
    const body = (await req.json()) as { sessionId?: string } | null;
    const sessionId = body?.sessionId;
    if (!sessionId) {
      return NextResponse.json({ error: messages.failed }, { status: 400 });
    }

    const result = await deliverCustomerReceipt(sessionId, { waitMs: 8000 });
    if (result.skipped === "not_paid") {
      return NextResponse.json({ error: messages.notPaid }, { status: 400 });
    }
    if (result.customerReceipt === "skipped_no_email") {
      return NextResponse.json(
        { error: messages.noEmail },
        { status: 400 },
      );
    }

    const alreadySent = result.customerReceipt === "already_sent";
    return NextResponse.json({
      success: true,
      alreadySent,
      message: alreadySent ? "領収書はすでに送信済みです" : "領収書をメールで送信しました",
      receipt_number: receiptNumberFor(sessionId),
    });
  } catch (error: unknown) {
    if (error instanceof OrderEmailInProgressError) {
      return NextResponse.json(
        { error: messages.inProgress },
        { status: 409 },
      );
    }
    console.error("[send-receipt] send failed", errorSummary(error));
    return NextResponse.json(
      { error: messages.failed },
      { status: error instanceof Stripe.errors.StripeError ? 400 : 500 },
    );
  }
}

function errorSummary(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
