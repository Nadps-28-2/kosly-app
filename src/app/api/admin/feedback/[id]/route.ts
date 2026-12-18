import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { db } from "@/db";
import { feedbackTickets } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidUuid, isValidEnum } from "@/lib/validation";

const ALLOWED_STATUSES = ["baru", "diproses", "selesai"] as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-feedback-patch-${ip}`, { windowMs: 60000, maxRequests: 30 });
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
    const { id: rawId } = await params;
    const id = sanitizeString(rawId, 100);
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Format ID tiket tidak valid" },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const updateData: Record<string, any> = { updatedAt: new Date() };

    let hasNonEmptyReply = false;
    if (body.adminReply !== undefined) {
      const reply = sanitizeString(body.adminReply, 2000);
      updateData.adminReply = reply;
      if (reply.trim() !== "") {
        hasNonEmptyReply = true;
      }
    }

    if (body.status !== undefined) {
      const status = sanitizeString(body.status, 30);
      if (!isValidEnum(status, ALLOWED_STATUSES)) {
        return NextResponse.json(
          { success: false, error: "Status tiket tidak valid (baru | diproses | selesai)" },
          { status: 400 }
        );
      }
      updateData.status = status;
    } else if (hasNonEmptyReply) {
      updateData.status = "selesai";
    }

    const [updatedTicket] = await db
      .update(feedbackTickets)
      .set(updateData)
      .where(eq(feedbackTickets.id, id))
      .returning();

    if (!updatedTicket) {
      return NextResponse.json(
        { success: false, error: "Tiket tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      ticket: updatedTicket,
    });
  } catch (error: any) {
    console.error("PATCH /api/admin/feedback/[id] error:", error);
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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-feedback-delete-${ip}`, { windowMs: 60000, maxRequests: 30 });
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
    const { id: rawId } = await params;
    const id = sanitizeString(rawId, 100);
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Format ID tiket tidak valid" },
        { status: 400 }
      );
    }

    const [deletedTicket] = await db
      .delete(feedbackTickets)
      .where(eq(feedbackTickets.id, id))
      .returning();

    if (!deletedTicket) {
      return NextResponse.json(
        { success: false, error: "Tiket tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error: any) {
    console.error("DELETE /api/admin/feedback/[id] error:", error);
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
