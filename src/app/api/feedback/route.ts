import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { feedbackTickets, accounts, properties } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidEnum } from "@/lib/validation";

const ALLOWED_CATEGORIES = ["saran", "masukan", "komplain", "bug"] as const;

export async function GET(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`feedback-get-${ip}`, { windowMs: 60000, maxRequests: 30 });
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

    if (!feedbackTickets) {
      throw new Error("feedbackTickets schema definition is undefined");
    }

    const userId = sessionData.user.id;
    const tickets = await db
      .select()
      .from(feedbackTickets)
      .where(eq(feedbackTickets.ownerUserId, userId))
      .orderBy(desc(feedbackTickets.createdAt))
      .limit(100);

    return NextResponse.json({
      success: true,
      tickets,
    });
  } catch (error: any) {
    console.error("GET /api/feedback error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`feedback-post-${ip}`, { windowMs: 60000, maxRequests: 10 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak pengiriman pesan. Silakan coba beberapa saat lagi." },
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

    const currentUser = sessionData.user;
    const userId = currentUser.id;
    const userEmail = currentUser.email || "";

    const body = await request.json().catch(() => ({}));
    const category = sanitizeString(body.category, 30);
    const subject = sanitizeString(body.subject, 200);
    const message = sanitizeString(body.message, 2000);

    if (!isValidEnum(category, ALLOWED_CATEGORIES)) {
      return NextResponse.json(
        { success: false, error: "Kategori masukan/saran/komplain/bug tidak valid." },
        { status: 400 }
      );
    }

    if (!subject || subject.length < 3) {
      return NextResponse.json(
        { success: false, error: "Subjek minimal harus 3 karakter." },
        { status: 400 }
      );
    }

    if (!message || message.length < 10) {
      return NextResponse.json(
        { success: false, error: "Pesan/kendala minimal harus 10 karakter." },
        { status: 400 }
      );
    }

    if (!feedbackTickets) {
      throw new Error("feedbackTickets schema definition is undefined");
    }

    // Find user's kos name
    let kosName = "Kos Milik " + (currentUser.name || "Pemilik");
    try {
      const [acc] = await db
        .select()
        .from(accounts)
        .where(eq(accounts.ownerUserId, userId))
        .limit(1);

      if (acc) {
        const [prop] = await db
          .select()
          .from(properties)
          .where(eq(properties.accountId, acc.id))
          .limit(1);

        if (prop && prop.namaKos) {
          kosName = prop.namaKos;
        } else if (acc.namaPemilik) {
          kosName = `Kos ${acc.namaPemilik}`;
        }
      }
    } catch {
      // fallback
    }

    const [newTicket] = await db
      .insert(feedbackTickets)
      .values({
        ownerUserId: userId,
        kosName,
        userEmail,
        category,
        subject,
        message,
        status: "baru",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({
      success: true,
      ticket: newTicket,
    });
  } catch (error: any) {
    console.error("POST /api/feedback error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Terjadi kesalahan internal pada server" },
      { status: 500 }
    );
  }
}
