import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/db";
import { accounts, subscriptionPayments } from "@/db/schema";
import {
  MidtransApiError,
  cancelMidtransTransaction,
  checkMidtransTransactionStatus,
  mapMidtransTransactionStatus,
} from "@/lib/midtrans";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString } from "@/lib/validation";
import { reconcileAccountSubscription } from "../verify/route";

type RemotePaymentStatus =
  | "pending"
  | "success"
  | "failed"
  | "cancelled"
  | "expired"
  | "superseded";

function localPaymentStatus(remoteStatus: unknown): RemotePaymentStatus {
  const status = String(remoteStatus || "").toLowerCase();
  if (["cancel", "deny"].includes(status)) return "cancelled";
  if (status === "expire") return "expired";
  if (mapMidtransTransactionStatus(status) === "success") return "success";
  if (status === "failure") return "failed";
  return "pending";
}

function storedPaymentStatus(status: string): RemotePaymentStatus {
  const normalized = status.toLowerCase();
  if (["success", "paid", "settlement", "capture", "berhasil"].includes(normalized)) return "success";
  if (normalized === "pending") return "pending";
  if (["cancelled", "canceled"].includes(normalized)) return "cancelled";
  if (normalized === "expired") return "expired";
  if (normalized === "superseded") return "superseded";
  return "failed";
}

function isKnownCancelDecline(error: unknown): boolean {
  return error instanceof MidtransApiError &&
    [400, 404, 405, 409, 412, 422].includes(error.statusCode);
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
      if (["cancelled", "canceled", "expired", "failed", "superseded"].includes(payment.status.toLowerCase())) {
        return NextResponse.json({
          success: true,
          cancelled: ["cancelled", "canceled", "expired", "superseded"].includes(payment.status.toLowerCase()),
          paymentStatus: payment.status,
          message: payment.status.toLowerCase() === "superseded"
            ? "Resume transaksi dinonaktifkan di Kosly. Periksa status pembayaran sebelum checkout kembali."
            : undefined,
        });
      }
      return NextResponse.json(
        { success: false, error: "Transaksi tidak lagi berstatus pending.", paymentStatus: payment.status },
        { status: 409 }
      );
    }

    const readCurrentStatus = async () => {
      const [current] = await database
        .select({ status: subscriptionPayments.status })
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, payment.id))
        .limit(1);
      return storedPaymentStatus(current?.status ?? "pending");
    };

    const persistStatus = async (status: RemotePaymentStatus) => {
      if (status !== "pending") {
        await database
          .update(subscriptionPayments)
          .set({ status, snapToken: null })
          .where(and(
            eq(subscriptionPayments.id, payment.id),
            eq(subscriptionPayments.status, "pending")
          ));
      }

      const actualStatus = await readCurrentStatus();
      if (actualStatus === "success") {
        await reconcileAccountSubscription(account.id, database);
      }
      return actualStatus;
    };

    const statusResponse = (status: RemotePaymentStatus, message?: string, fallback = false) => {
      if (status === "success") {
        return NextResponse.json(
          {
            success: false,
            code: "PAYMENT_ALREADY_COMPLETED",
            paymentStatus: status,
            error: message || "Pembayaran sudah settlement/capture dan tidak dapat dibatalkan.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({
        success: true,
        cancelled: ["cancelled", "expired", "superseded"].includes(status),
        paymentStatus: status,
        fallback,
        message: message || "Status transaksi telah disinkronkan.",
      });
    };

    const markSuperseded = async (message: string) => {
      const status = await persistStatus("superseded");
      return statusResponse(status, status === "success"
        ? "Pembayaran sudah berhasil diverifikasi; pembatalan ditolak."
        : message, status === "superseded");
    };

    let remoteStatus: Record<string, unknown>;
    try {
      remoteStatus = await checkMidtransTransactionStatus(payment.midtransOrderId);
    } catch (error) {
      console.error("Could not sync Midtrans status before cancel:", error);
      if (error instanceof MidtransApiError && error.statusCode === 404) {
        return markSuperseded(
          "Midtrans tidak menemukan transaksi aktif. Resume pembayaran dinonaktifkan di Kosly; buat transaksi baru bila masih ingin berlangganan."
        );
      }
      return NextResponse.json(
        { success: false, error: "Status transaksi belum dapat diverifikasi. Coba lagi sebentar." },
        { status: 502 }
      );
    }

    const beforeCancel = await persistStatus(localPaymentStatus(remoteStatus.transaction_status));
    if (beforeCancel !== "pending") {
      return statusResponse(
        beforeCancel,
        beforeCancel === "success"
          ? "Pembayaran sudah settlement/capture dan tidak dapat dibatalkan."
          : "Transaksi sudah berakhir di Midtrans."
      );
    }

    let cancelAccepted = false;
    let cancelError: unknown = null;
    try {
      await cancelMidtransTransaction(payment.midtransOrderId);
      cancelAccepted = true;
    } catch (error) {
      cancelError = error;
      console.error("Midtrans cancel request failed; checking transaction status:", error);
    }

    try {
      const latest = await checkMidtransTransactionStatus(payment.midtransOrderId);
      const status = await persistStatus(localPaymentStatus(latest.transaction_status));
      if (status !== "pending") {
        return statusResponse(
          status,
          status === "success"
            ? "Pembayaran sudah settlement/capture dan tidak dapat dibatalkan."
            : "Transaksi telah berakhir di Midtrans."
        );
      }
    } catch (error) {
      console.error("Could not confirm Midtrans cancel status:", error);
      if (cancelAccepted || isKnownCancelDecline(cancelError)) {
        return markSuperseded(
          "Transaksi tidak dapat dibatalkan langsung oleh Midtrans. Resume dinonaktifkan di Kosly; bila Anda sudah membayar lewat sesi lama, hubungi dukungan Kosly sebelum membuat transaksi baru."
        );
      }
    }

    if (!cancelAccepted && isKnownCancelDecline(cancelError)) {
      return markSuperseded(
        cancelError instanceof MidtransApiError && cancelError.statusCode === 404
          ? "Midtrans tidak menemukan transaksi aktif. Resume pembayaran dinonaktifkan di Kosly; buat transaksi baru bila masih ingin berlangganan."
          : "Metode pembayaran ini tidak mendukung pembatalan instan. Resume dinonaktifkan di Kosly; bila Anda sudah membayar lewat sesi lama, hubungi dukungan Kosly sebelum membuat transaksi baru."
      );
    }

    if (cancelAccepted) {
      return markSuperseded(
        "Permintaan pembatalan diterima, tetapi status Midtrans belum berubah. Resume dinonaktifkan di Kosly; periksa transaksi lama sebelum membayar kembali."
      );
    }

    return NextResponse.json(
      { success: false, error: "Midtrans belum mengonfirmasi pembatalan. Transaksi tetap pending; coba lagi nanti." },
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
