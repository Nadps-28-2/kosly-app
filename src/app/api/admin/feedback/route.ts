import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { db } from "@/db";
import { feedbackTickets } from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function GET(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-feedback-get-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    await requireAdminSession();
    if (!feedbackTickets) {
      throw new Error("feedbackTickets schema definition is undefined");
    }

    const tickets = await db
      .select()
      .from(feedbackTickets)
      .orderBy(desc(feedbackTickets.createdAt))
      .limit(100);

    return NextResponse.json({
      success: true,
      tickets,
    });
  } catch (error: any) {
    console.error("GET /api/admin/feedback error:", error);
    const message = error.message?.includes("Forbidden") || error.message?.includes("Unauthorized")
      ? error.message
      : "Terjadi kesalahan internal pada server";
    const status = error.message?.includes("Forbidden") ? 403 : error.message?.includes("Unauthorized") ? 401 : 500;
    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
