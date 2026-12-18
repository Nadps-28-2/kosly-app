import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/db";
import { accounts, subscriptionPayments, properties } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { checkMidtransTransactionStatus } from "@/lib/midtrans";
import { reconcileAccountSubscription } from "../verify/route";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function GET(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`subscription-status-${ip}`, { windowMs: 60000, maxRequests: 30 });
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

    // Get account
    const [acc] = await database
      .select()
      .from(accounts)
      .where(eq(accounts.ownerUserId, userId))
      .limit(1);

    if (!acc) {
      return NextResponse.json({
        success: true,
        account: null,
        payments: [],
      });
    }

    // Auto-verify at most 1 latest pending payment on status check to prevent Cloudflare Worker Error 1102 (CPU/memory limit)
    const paymentsList = await database
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.accountId, acc.id));

    const pendingPayments = paymentsList.filter(
      (p) => (p.status || "").toLowerCase() === "pending"
    );
    if (pendingPayments.length > 0) {
      const p = pendingPayments[pendingPayments.length - 1];
      try {
        const midtransStatus = await checkMidtransTransactionStatus(
          p.midtransOrderId
        );
        const txStatus = (
          midtransStatus.transaction_status ||
          midtransStatus.status ||
          ""
        ).toLowerCase();

        let newStatus = "success";
        if (
          txStatus === "deny" ||
          txStatus === "expire" ||
          txStatus === "cancel" ||
          txStatus === "gagal"
        ) {
          newStatus = "failed";
        }

        await database
          .update(subscriptionPayments)
          .set({
            status: newStatus,
            metode: midtransStatus.payment_type
              ? midtransStatus.payment_type.toUpperCase()
              : p.metode,
            dibayarPada: new Date(),
          })
          .where(eq(subscriptionPayments.id, p.id));
      } catch (err) {
        console.error("Error checking pending payment status:", err);
      }
    }

    // Reconcile account subscription dates and plan name
    await reconcileAccountSubscription(acc.id, database);

    // Fetch latest account and payments
    const [updatedAcc] = await database
      .select()
      .from(accounts)
      .where(eq(accounts.id, acc.id))
      .limit(1);

    const payments = await database
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.accountId, acc.id))
      .orderBy(desc(subscriptionPayments.dibayarPada));

    const [prop] = await database
      .select()
      .from(properties)
      .where(eq(properties.accountId, acc.id))
      .limit(1);

    // Fetch trialDays from adminSettings
    const { adminSettings } = await import("@/db/schema");
    const [settings] = await database.select().from(adminSettings).limit(1);
    const trialDays: number = settings?.trialDays ?? 7;

    return NextResponse.json({
      success: true,
      account: {
        id: updatedAcc.id,
        planStatus: updatedAcc.planStatus,
        planName: updatedAcc.planName,
        trialEndsAt: updatedAcc.trialEndsAt,
        subscriptionEndsAt: updatedAcc.subscriptionEndsAt,
        readOnlySince: updatedAcc.readOnlySince,
        namaPemilik: updatedAcc.namaPemilik,
        noWa: updatedAcc.noWa,
        trialDays,
      },
      property: prop ? {
        namaKos: prop.namaKos,
        alamat: prop.alamat,
        tanggalJatuhTempoDefault: prop.tanggalJatuhTempoDefault,
        infoRekening: prop.infoRekening,
        aturanDenda: prop.aturanDenda,
        templateWa: prop.templateWa,
      } : null,
      payments,
    });
  } catch (error: any) {
    console.error("GET /api/subscription/status error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}
