import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { feedbackTickets } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidUuid } from "@/lib/validation";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`feedback-delete-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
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
    const { id: rawId } = await params;
    const id = sanitizeString(rawId, 100);
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Format ID tiket tidak valid" },
        { status: 400 }
      );
    }

    if (!feedbackTickets) {
      throw new Error("feedbackTickets schema definition is undefined");
    }

    const [deletedTicket] = await db
      .delete(feedbackTickets)
      .where(and(eq(feedbackTickets.id, id), eq(feedbackTickets.ownerUserId, userId)))
      .returning();

    if (!deletedTicket) {
      return NextResponse.json(
        { success: false, error: "Tiket tidak ditemukan atau tidak memiliki akses" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error: any) {
    console.error("DELETE /api/feedback/[id] error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}
