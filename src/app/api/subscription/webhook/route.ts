import { NextResponse } from "next/server";
import { db } from "@/db";
import { accounts, subscriptionPayments } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import {
  mapMidtransTransactionStatus,
  verifyMidtransSignature,
} from "@/lib/midtrans";
import { reconcileAccountSubscription } from "../verify/route";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`subscription-webhook-${ip}`, { windowMs: 60000, maxRequests: 60 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const notification = await request.json().catch(() => ({}));
    const rawOrderId = notification.order_id;
    const order_id = rawOrderId ? sanitizeString(rawOrderId, 100) : "";
    const status_code = sanitizeString(notification.status_code || "", 10);
    const gross_amount = sanitizeString(String(notification.gross_amount || ""), 50);
    const signature_key = sanitizeString(notification.signature_key || "", 255);
    const transaction_status = sanitizeString(notification.transaction_status || "", 50);
    const payment_type = sanitizeString(notification.payment_type || "", 50);

    if (!order_id) {
      return NextResponse.json(
        { success: false, error: "Missing order_id in notification" },
        { status: 400 }
      );
    }

    const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim().replace(/^['"]|['"]$/g, "");
    if (!serverKey || !signature_key) {
      console.warn(`Missing serverKey or signature_key for order_id: ${order_id}`);
      return NextResponse.json(
        { success: false, error: "Invalid signature key" },
        { status: 403 }
      );
    }

    // Verify signature key
    const isValidSignature = verifyMidtransSignature(
      order_id,
      status_code || "",
      gross_amount || "",
      signature_key || ""
    );

    if (!isValidSignature) {
      console.warn(`Invalid Midtrans signature for order_id: ${order_id}`);
      return NextResponse.json(
        { success: false, error: "Invalid signature key" },
        { status: 403 }
      );
    }

    // Find subscription payment record
    const [paymentRecord] = await db
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.midtransOrderId, order_id))
      .limit(1);

    if (!paymentRecord) {
      return NextResponse.json(
        { success: false, error: "Order not found in database" },
        { status: 404 }
      );
    }

    const storedStatus = paymentRecord.status.toLowerCase();
    const blockedStatuses = ["cancelled", "canceled", "expired", "failed", "superseded"];
    if (blockedStatuses.includes(storedStatus)) {
      return NextResponse.json({
        success: true,
        ignored: true,
        status: storedStatus,
      });
    }

    const normalizedRemoteStatus = transaction_status.toLowerCase();
    const newStatus =
      normalizedRemoteStatus === "expire" ? "expired" :
      ["cancel", "deny"].includes(normalizedRemoteStatus) ? "cancelled" :
      mapMidtransTransactionStatus(normalizedRemoteStatus);

    const [updatedPayment] = await db
      .update(subscriptionPayments)
      .set({
        status: newStatus,
        snapToken: newStatus === "pending" ? paymentRecord.snapToken : null,
        metode: payment_type ? payment_type.toUpperCase() : paymentRecord.metode,
        dibayarPada: new Date(),
      })
      .where(and(
        eq(subscriptionPayments.id, paymentRecord.id),
        eq(subscriptionPayments.status, "pending")
      ))
      .returning({ id: subscriptionPayments.id });

    if (!updatedPayment) {
      const [currentPayment] = await db
        .select({ status: subscriptionPayments.status })
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, paymentRecord.id))
        .limit(1);
      const currentStatus = currentPayment?.status.toLowerCase() || "unknown";
      if (currentStatus === "success" && newStatus === "success") {
        await reconcileAccountSubscription(paymentRecord.accountId);
      }
      return NextResponse.json({
        success: true,
        ignored: currentStatus !== "success",
        status: currentStatus,
      });
    }

    if (newStatus === "success") {
      await reconcileAccountSubscription(paymentRecord.accountId);
    }

    return NextResponse.json({ success: true, status: newStatus });
  } catch (error: any) {
    console.error("POST /api/subscription/webhook error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}
