import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, subscriptionPayments, adminSettings } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { createMidtransSnapToken } from "@/lib/midtrans";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidEnum } from "@/lib/validation";

const ALLOWED_PLAN_TYPES = ["monthly", "quarterly", "yearly"] as const;

export async function POST(request: Request) {
  try {
    if (process.env.NEXT_PUBLIC_MANUAL_BILLING_ONLY === "true") {
      return NextResponse.json(
        {
          success: false,
          code: "MANUAL_BILLING_ONLY",
          error: "Pembayaran online sedang dinonaktifkan. Silakan hubungi Kosly melalui WhatsApp untuk aktivasi atau perpanjangan.",
        },
        { status: 503 }
      );
    }

    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`subscription-checkout-${ip}`, { windowMs: 60000, maxRequests: 15 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan. Silakan coba lagi nanti." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const sessionData = await auth.api.getSession({
      headers: await headers(),
    });
    if (!sessionData || !sessionData.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const userId = sessionData.user.id;
    const body = await request.json().catch(() => ({}));
    const metode = sanitizeString(body.metode || "QRIS", 50);
    const rawPlanType = body.planType || "monthly";

    if (!isValidEnum(rawPlanType, ALLOWED_PLAN_TYPES)) {
      return NextResponse.json(
        { success: false, error: "Tipe paket langganan tidak valid." },
        { status: 400 }
      );
    }
    const planType = rawPlanType;

    // Fetch dynamic prices from admin_settings if available
    let [settings] = await db.select().from(adminSettings).limit(1);
    let nominal = 79000;
    let periodeDitambah = "1 Bulan";

    let monthlyP = settings ? Number(settings.monthlyPrice) : 79000;
    let quarterlyP = settings ? Number(settings.quarterlyPrice) : 210000;
    let yearlyP = settings ? Number(settings.yearlyPrice) : 750000;

    if (monthlyP === 50000 || !monthlyP) monthlyP = 79000;
    if (quarterlyP === 140000 || !quarterlyP) quarterlyP = 210000;
    if (yearlyP === 500000 || !yearlyP) yearlyP = 750000;

    if (planType === "quarterly") {
      nominal = quarterlyP;
      periodeDitambah = "3 Bulan";
    } else if (planType === "yearly") {
      nominal = yearlyP;
      periodeDitambah = "1 Tahun";
    } else {
      nominal = monthlyP;
      periodeDitambah = "1 Bulan";
    }

    // Find or create account for user
    let [acc] = await db
      .select()
      .from(accounts)
      .where(eq(accounts.ownerUserId, userId))
      .limit(1);

    if (!acc) {
      const trialDays = settings ? settings.trialDays : 7;
      const trialEndsAt = new Date(
        Date.now() + trialDays * 24 * 60 * 60 * 1000
      );
      const [newAcc] = await db
        .insert(accounts)
        .values({
          ownerUserId: userId,
          namaPemilik: sessionData.user.name || "Pemilik Kos",
          email: sessionData.user.email || "",
          noWa: "",
          planStatus: "trial",
          planName: `Trial ${trialDays} Hari`,
          trialEndsAt,
          createdAt: new Date(),
        })
        .returning();
      acc = newAcc;
    }

    const [existingPending] = await db
      .select()
      .from(subscriptionPayments)
      .where(and(
        eq(subscriptionPayments.accountId, acc.id),
        eq(subscriptionPayments.status, "pending")
      ))
      .orderBy(desc(subscriptionPayments.dibayarPada))
      .limit(1);
    if (
      existingPending?.snapToken &&
      existingPending.expiresAt &&
      existingPending.expiresAt.getTime() > Date.now()
    ) {
      return NextResponse.json(
        {
          success: false,
          code: "PENDING_PAYMENT_EXISTS",
          error: "Selesaikan atau lanjutkan transaksi yang masih berlaku sebelum membuat transaksi baru.",
          pendingPayment: {
            orderId: existingPending.midtransOrderId,
            token: existingPending.snapToken,
            expiresAt: existingPending.expiresAt,
            nominal: Number(existingPending.nominal),
            periodeDitambah: existingPending.periodeDitambah,
          },
        },
        { status: 409 }
      );
    }

    const orderId = `KOSLY-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "")}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // Call Midtrans Snap API first. If it fails (e.g. Unauthorized), it will throw and no payment record is created.
    const snapResult = await createMidtransSnapToken({
      orderId,
      grossAmount: nominal,
      expiresAt,
      customer: {
        namaPemilik: acc.namaPemilik,
        email: acc.email,
        noWa: acc.noWa || "08123456789",
      },
      itemDetails: [
        {
          id: `kosly-pro-${planType}`,
          price: nominal,
          quantity: 1,
          name: `Paket Kosly Pro (${periodeDitambah})`,
        },
      ],
    });

    // Insert pending subscription payment into PostgreSQL only after successful token creation
    const [paymentRecord] = await db
      .insert(subscriptionPayments)
      .values({
        accountId: acc.id,
        midtransOrderId: orderId,
        status: "pending",
        metode,
        nominal: String(nominal),
        snapToken: snapResult.isSimulation ? null : snapResult.token,
        expiresAt: snapResult.isSimulation ? null : expiresAt,
        dibayarPada: new Date(),
        periodeDitambah,
      })
      .returning();

    return NextResponse.json({
      success: true,
      orderId,
      token: snapResult.token,
      redirectUrl: snapResult.redirectUrl,
      isSimulation: snapResult.isSimulation,
      message: snapResult.message || "Transaksi Midtrans berhasil diinisiasi.",
      payment: paymentRecord,
    });
  } catch (error: any) {
    console.error("POST /api/subscription/checkout error:", error);
    const clientMessage = error.message?.includes("Unauthorized")
      ? error.message
      : "Terjadi kesalahan internal saat memproses checkout";
    return NextResponse.json(
      { success: false, error: clientMessage },
      { status: error.message?.includes("Unauthorized") ? 401 : 500 }
    );
  }
}
