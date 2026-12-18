import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { db } from "@/db";
import { accounts, user, subscriptionPayments, adminSettings } from "@/db/schema";
import { desc, eq, not } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function GET(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-overview-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    await requireAdminSession();

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@kosly.id").toLowerCase();

    // Fetch accounts and subscription payments in parallel with Promise.all to eliminate N+1 query waterfalls
    const [allAccounts, allPayments] = await Promise.all([
      db
        .select({
          id: accounts.id,
          ownerUserId: user.id,
          namaPemilik: accounts.namaPemilik,
          email: accounts.email,
          noWa: accounts.noWa,
          planStatus: accounts.planStatus,
          planName: accounts.planName,
          trialEndsAt: accounts.trialEndsAt,
          subscriptionEndsAt: accounts.subscriptionEndsAt,
          readOnlySince: accounts.readOnlySince,
          createdAt: accounts.createdAt,
          userName: user.name,
          userEmail: user.email,
        })
        .from(user)
        .leftJoin(accounts, eq(user.id, accounts.ownerUserId))
        .where(not(eq(user.email, adminEmail)))
        .orderBy(desc(user.createdAt)),
      db
        .select({
          id: subscriptionPayments.id,
          accountId: subscriptionPayments.accountId,
          midtransOrderId: subscriptionPayments.midtransOrderId,
          nominal: subscriptionPayments.nominal,
          status: subscriptionPayments.status,
          metode: subscriptionPayments.metode,
          periodeDitambah: subscriptionPayments.periodeDitambah,
          dibayarPada: subscriptionPayments.dibayarPada,
          ownerName: accounts.namaPemilik,
          ownerEmail: accounts.email,
        })
        .from(subscriptionPayments)
        .leftJoin(accounts, eq(subscriptionPayments.accountId, accounts.id))
        .orderBy(desc(subscriptionPayments.dibayarPada)),
    ]);

    // Calculate total revenue
    let totalRevenue = 0;
    for (const p of allPayments) {
      const statusLower = (p.status || "").toLowerCase();
      if (
        [
          "settlement",
          "success",
          "paid",
          "capture",
          "berhasil",
        ].includes(statusLower) ||
        !p.status
      ) {
        totalRevenue += parseFloat(String(p.nominal || 0));
      }
    }

    // Calculate counts
    const totalOwners = allAccounts.length;
    let activeCount = 0;
    let trialCount = 0;
    let suspendedCount = 0;

    for (const acc of allAccounts) {
      const status = acc.planStatus || "trial";
      if (status === "active" || status === "aktif") {
        activeCount++;
      } else if (status === "trial") {
        trialCount++;
      } else if (status === "suspended" || status === "read_only") {
        suspendedCount++;
      } else {
        trialCount++;
      }
    }

    return NextResponse.json({
      success: true,
      stats: {
        totalOwners,
        activeCount,
        trialCount,
        suspendedCount,
        totalRevenue,
      },
      accounts: allAccounts,
      recentPayments: allPayments.slice(0, 10),
    });
  } catch (error: any) {
    console.error("GET /api/admin/overview error:", error);
    const isUnauthorized = error.message?.includes("Unauthorized");
    const isForbidden = error.message?.includes("Forbidden");
    const status = isUnauthorized ? 401 : isForbidden ? 403 : 500;
    const clientError = status === 500 ? "Terjadi kesalahan internal pada server" : error.message;
    return NextResponse.json(
      { success: false, error: clientError },
      { status }
    );
  }
}
