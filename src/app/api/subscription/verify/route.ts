import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { accounts, subscriptionPayments } from "@/db/schema";
import { and, eq, asc } from "drizzle-orm";
import {
  checkMidtransTransactionStatus,
  mapMidtransTransactionStatus,
} from "@/lib/midtrans";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString } from "@/lib/validation";

export async function reconcileAccountSubscription(
  accountId: string,
  database: ReturnType<typeof getDb> = getDb()
) {
  await database.transaction(async (tx) => {
    const [acc] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);

    if (!acc) return;

    const payments = await tx
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.accountId, accountId))
      .orderBy(asc(subscriptionPayments.dibayarPada), asc(subscriptionPayments.id));

    const successfulPayments = payments.filter((p) => {
      const s = (p.status || "").toLowerCase();
      return ["success", "paid", "settlement", "capture", "berhasil"].includes(s);
    });

    if (successfulPayments.length === 0) {
      return;
    }

    // Idempotency: Start from active subscriptionEndsAt if in future, else trialEndsAt / now, and skip already applied payments
    let currentEnd = acc.subscriptionEndsAt && new Date(acc.subscriptionEndsAt) > new Date()
      ? new Date(acc.subscriptionEndsAt)
      : (acc.trialEndsAt ? new Date(acc.trialEndsAt) : new Date(acc.createdAt || Date.now()));
    const now = new Date();
    if (currentEnd < now) {
      currentEnd = new Date(now);
    }

    let newlyApplied = false;
    for (const p of successfulPayments) {
      if ((p as any).appliedAt) {
        continue;
      }

      const base = currentEnd > now ? currentEnd : now;
      const nextDate = new Date(base);
      const periode = (p.periodeDitambah || "").toLowerCase();
      if (
        periode.includes("3") ||
        periode.includes("quarterly") ||
        periode.includes("3 bulan")
      ) {
        nextDate.setMonth(nextDate.getMonth() + 3);
      } else if (
        periode.includes("tahun") ||
        periode.includes("year") ||
        periode.includes("1 tahun")
      ) {
        nextDate.setFullYear(nextDate.getFullYear() + 1);
      } else {
        nextDate.setMonth(nextDate.getMonth() + 1);
      }
      currentEnd = nextDate;

      await tx
        .update(subscriptionPayments)
        .set({ appliedAt: new Date() })
        .where(eq(subscriptionPayments.id, p.id));
      newlyApplied = true;
    }

    if (newlyApplied) {
      const latestPayment = successfulPayments[successfulPayments.length - 1];
      const planName =
        latestPayment && latestPayment.periodeDitambah
          ? `Paket Kosly Pro (${latestPayment.periodeDitambah})`
          : acc.planName || "Paket Kosly Pro";

      await tx
        .update(accounts)
        .set({
          planStatus: "active",
          planName,
          subscriptionEndsAt: currentEnd,
          readOnlySince: null,
        })
        .where(eq(accounts.id, accountId));
    }
  });
}

function clientPaymentStatus(status: string): "success" | "pending" | "failed" {
  const normalized = status.toLowerCase();
  if (["success", "paid", "settlement", "capture", "berhasil"].includes(normalized)) return "success";
  return normalized === "pending" ? "pending" : "failed";
}

export async function POST(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`subscription-verify-${ip}`, { windowMs: 60000, maxRequests: 20 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan. Silakan coba lagi nanti." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const database = getDb();
    const auth = getAuth(database);
    const sessionData = await auth.api.getSession({
      headers: await headers(),
    });
    if (!sessionData || !sessionData.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const userId = sessionData.user.id;
    const body = await request.json().catch(() => ({}));
    const targetOrderId = body.orderId ? sanitizeString(body.orderId, 100) : undefined;

    const [acc] = await database
      .select()
      .from(accounts)
      .where(eq(accounts.ownerUserId, userId))
      .limit(1);

    if (!acc) {
      return NextResponse.json({ success: true, verifiedCount: 0 });
    }

    let paymentsToCheck = await database
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.accountId, acc.id));

    if (targetOrderId) {
      paymentsToCheck = paymentsToCheck.filter(
        (p) => p.midtransOrderId === targetOrderId
      );
    } else {
      paymentsToCheck = paymentsToCheck.filter(
        (p) => (p.status || "").toLowerCase() === "pending"
      );
    }

    let verifiedCount = 0;
    let targetPaymentStatus: "success" | "pending" | "failed" | null = null;
    for (const payment of paymentsToCheck) {
      if (payment.status.toLowerCase() !== "pending") {
        if (payment.midtransOrderId === targetOrderId) {
          targetPaymentStatus = clientPaymentStatus(payment.status);
        }
        continue;
      }

      const midtransStatus = await checkMidtransTransactionStatus(
        payment.midtransOrderId
      );
      const newStatus = mapMidtransTransactionStatus(
        midtransStatus.transaction_status
      );

      const [updatedPayment] = await database
        .update(subscriptionPayments)
        .set({
          status: newStatus,
          snapToken: newStatus === "pending" ? payment.snapToken : null,
          metode: midtransStatus.payment_type
            ? midtransStatus.payment_type.toUpperCase()
            : payment.metode,
          dibayarPada: new Date(),
        })
        .where(and(
          eq(subscriptionPayments.id, payment.id),
          eq(subscriptionPayments.status, "pending")
        ))
        .returning({ id: subscriptionPayments.id });

      if (!updatedPayment) {
        const [currentPayment] = await database
          .select({ status: subscriptionPayments.status })
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, payment.id))
          .limit(1);
        if (payment.midtransOrderId === targetOrderId) {
          targetPaymentStatus = clientPaymentStatus(currentPayment?.status ?? "failed");
        }
        continue;
      }
      if (payment.midtransOrderId === targetOrderId) {
        targetPaymentStatus = newStatus;
      }
      verifiedCount++;
    }

    await reconcileAccountSubscription(acc.id, database);

    return NextResponse.json({
      success: true,
      verifiedCount,
      paymentStatus: targetPaymentStatus,
    });
  } catch (error: any) {
    console.error("POST /api/subscription/verify error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}
