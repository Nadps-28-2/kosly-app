import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/db";
import { accounts, subscriptionPayments } from "@/db/schema";
import {
  cancelMidtransTransaction,
  checkMidtransTransactionStatus,
  mapMidtransTransactionStatus,
} from "@/lib/midtrans";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString } from "@/lib/validation";
import { reconcileAccountSubscription } from "../verify/route";

type RemotePaymentStatus = "pending" | "success" | "failed" | "cancelled" | "expired";

function localPaymentStatus(remoteStatus: unknown): RemotePaymentStatus {
  const status = String(remoteStatus || "").toLowerCase();
  if (status === "cancel") return "cancelled";
  if (status === "expire") return "expired";
  if (mapMidtransTransactionStatus(status) === "success") return "success";
  if (["deny", "failure"].includes(status)) return "failed";
  return "pending";
}

export async function POST(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateLimit = checkRateLimit(`subscription-cancel-${ip}`, {
      windowMs: 60000,
      maxRequests: 10,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan. Silakan coba lagi nanti." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
      );
    }

    const database = getDb();
    const auth = getAuth(database);
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const orderId = typeof body.orderId === "string"
      ? sanitizeString(body.orderId, 100)
      : "";
    if (!orderId) {
      return NextResponse.json({ success: false, error: "Nomor transaksi tidak valid." }, { status: 400 });
    }

    const [account] = await database
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.ownerUserId, session.user.id))
      .limit(1);
    if (!account) {
      return NextResponse.json({ success: false, error: "Akun langganan tidak ditemukan." }, { status: 404 });
    }

    const [payment] = await database
      .select()
      .from(subscriptionPayments)
      .where(and(
        eq(subscriptionPayments.accountId, account.id),
        eq(subscriptionPayments.midtransOrderId, orderId)
      ))
      .limit(1);
    if (!payment) {
      return NextResponse.json({ success: false, error: "Transaksi tidak ditemukan." }, { status: 404 });
    }

    if (payment.status.toLowerCase() !== "pending") {
      if (["cancelled", "canceled", "expired", "failed"].includes(payment.status.toLowerCase())) {
        return NextResponse.json({
          success: true,
          cancelled: payment.status.toLowerCase() === "cancelled" || payment.status.toLowerCase() === "canceled",
          paymentStatus: payment.status,
        });
      }
      return NextResponse.json(
        { success: false, error: "Transaksi tidak lagi berstatus pending.", paymentStatus: payment.status },
        { status: 409 }
      );
    }

    const syncStatus = async (remoteStatus: unknown) => {
      const status = localPaymentStatus(remoteStatus);
      if (status === "pending") return status;
      await database
        .update(subscriptionPayments)
        .set({ status, snapToken: null })
        .where(eq(subscriptionPayments.id, payment.id));
      if (status === "success") {
        await reconcileAccountSubscription(account.id, database);
      }
      return status;
    };

    let remoteStatus: Record<string, unknown>;
    try {
      remoteStatus = await checkMidtransTransactionStatus(payment.midtransOrderId);
    } catch (error) {
      console.error("Could not sync Midtrans status before cancel:", error);
      return NextResponse.json(
        { success: false, error: "Status transaksi belum dapat diverifikasi. Coba lagi sebentar." },
        { status: 502 }
      );
    }

    const beforeCancel = await syncStatus(remoteStatus.transaction_status);
    if (beforeCancel !== "pending") {
      return NextResponse.json({
        success: true,
        cancelled: beforeCancel === "cancelled" || beforeCancel === "expired",
        paymentStatus: beforeCancel,
        message: beforeCancel === "success"
          ? "Pembayaran sudah berhasil diverifikasi."
          : "Status transaksi telah disinkronkan.",
      });
    }

    try {
      await cancelMidtransTransaction(payment.midtransOrderId);
    } catch (error) {
      console.error("Midtrans cancel request failed; checking transaction status:", error);
      try {
        const latest = await checkMidtransTransactionStatus(payment.midtransOrderId);
        const status = await syncStatus(latest.transaction_status);
        if (status !== "pending") {
          return NextResponse.json({
            success: true,
            cancelled: status === "cancelled" || status === "expired",
            paymentStatus: status,
            message: status === "success"
              ? "Pembayaran sudah berhasil diverifikasi."
              : "Status transaksi telah disinkronkan.",
          });
        }
      } catch (syncError) {
        console.error("Could not verify Midtrans status after cancel request:", syncError);
      }
      return NextResponse.json(
        { success: false, error: "Midtrans belum mengonfirmasi pembatalan. Silakan coba lagi." },
        { status: 502 }
      );
    }

    try {
      const latest = await checkMidtransTransactionStatus(payment.midtransOrderId);
      const status = await syncStatus(latest.transaction_status);
      if (status !== "pending") {
        return NextResponse.json({
          success: true,
          cancelled: status === "cancelled" || status === "expired",
          paymentStatus: status,
          message: status === "success"
            ? "Pembayaran sudah berhasil diverifikasi."
            : "Transaksi telah dibatalkan atau kedaluwarsa.",
        });
      }
    } catch (error) {
      console.error("Could not confirm Midtrans cancel status:", error);
    }

    return NextResponse.json(
      { success: false, error: "Midtrans belum mengonfirmasi pembatalan. Token pembayaran tetap aktif." },
      { status: 502 }
    );
  } catch (error) {
    console.error("POST /api/subscription/cancel error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal saat membatalkan transaksi." },
      { status: 500 }
    );
  }
}
