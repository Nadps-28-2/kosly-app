import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts, properties, user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString } from "@/lib/validation";

export async function PATCH(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`account-profile-${ip}`, { windowMs: 60000, maxRequests: 20 });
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
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const userId = sessionData.user.id;
    const body = await request.json().catch(() => ({}));
    const namaPemilik = sanitizeString(body.namaPemilik, 100);
    const noWa = body.noWa !== undefined ? sanitizeString(body.noWa, 30) : undefined;
    const namaKos = body.namaKos !== undefined ? sanitizeString(body.namaKos, 100) : undefined;
    const rawRole = body.role;
    const roleMap: Record<string, string> = {
      pemilik: "pemilik",
      penjaga: "penjaga",
      admin: "pengelola_admin",
    };
    const role =
      typeof rawRole === "string" && roleMap[rawRole]
        ? roleMap[rawRole]
        : undefined;
    if (rawRole !== undefined && !role) {
      return NextResponse.json(
        { success: false, error: "Role pengelola tidak valid." },
        { status: 400 }
      );
    }

    if (!namaPemilik) {
      return NextResponse.json(
        { success: false, error: "Nama pemilik wajib diisi" },
        { status: 400 }
      );
    }

    const [acc] = await db
      .select()
      .from(accounts)
      .where(eq(accounts.ownerUserId, userId))
      .limit(1);

    if (!acc) {
      return NextResponse.json(
        { success: false, error: "Akun kos tidak ditemukan" },
        { status: 404 }
      );
    }

    const updateData: Record<string, any> = { namaPemilik };
    if (noWa !== undefined) {
      updateData.noWa = noWa;
    }

    const updated = await db.transaction(async (tx) => {
      if (role) {
        await tx.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
      }
      const [updatedAcc] = await tx
        .update(accounts)
        .set(updateData)
        .where(eq(accounts.id, acc.id))
        .returning();

      if (namaKos !== undefined && namaKos.trim()) {
        const existingProps = await tx
          .select()
          .from(properties)
          .where(eq(properties.accountId, acc.id))
          .limit(1);

        if (existingProps.length > 0) {
          await tx
            .update(properties)
            .set({ namaKos: namaKos.trim() })
            .where(eq(properties.id, existingProps[0].id));
        } else {
          await tx.insert(properties).values({
            accountId: acc.id,
            namaKos: namaKos.trim(),
            alamat: "Alamat belum diisi",
            tanggalJatuhTempoDefault: 10,
            infoRekening: JSON.stringify({ namaBank: "", nomorRekening: "", atasNama: "" }),
          });
        }
      }
      return updatedAcc;
    });

    const [updatedUser] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    return NextResponse.json({
      success: true,
      account: {
        id: updated.id,
        namaPemilik: updated.namaPemilik,
        noWa: updated.noWa,
        email: updated.email,
        planStatus: updated.planStatus,
        planName: updated.planName,
        trialEndsAt: updated.trialEndsAt,
        subscriptionEndsAt: updated.subscriptionEndsAt,
        role: updatedUser?.role || role || undefined,
      },
    });
  } catch (error: any) {
    console.error("PATCH /api/account/profile error:", error);
    const clientMessage = error.message?.includes("Akun") || error.message?.includes("Nama")
      ? error.message
      : "Terjadi kesalahan internal pada server";
    return NextResponse.json(
      { success: false, error: clientMessage },
      { status: 500 }
    );
  }
}
