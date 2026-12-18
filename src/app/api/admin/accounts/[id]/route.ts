import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { db } from "@/db";
import { accounts, session, user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidUuid, isValidEmail, isValidEnum } from "@/lib/validation";

const ALLOWED_PLAN_STATUSES = ["trial", "active", "suspended", "read_only", "aktif"] as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-accounts-patch-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    await requireAdminSession();
    const { id: rawId } = await params;
    const id = sanitizeString(rawId, 100);
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Format ID akun tidak valid" },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const updateData: Record<string, any> = {};

    const rawStatus = body.planStatus !== undefined ? body.planStatus : body.status;
    if (rawStatus !== undefined) {
      if (!isValidEnum(rawStatus, ALLOWED_PLAN_STATUSES)) {
        return NextResponse.json(
          { success: false, error: "Status paket tidak valid" },
          { status: 400 }
        );
      }
      updateData.planStatus = rawStatus;
    }

    const rawPlanName = body.planName !== undefined ? body.planName : body.plan_name;
    if (rawPlanName !== undefined) {
      updateData.planName = sanitizeString(rawPlanName, 100);
    }

    const rawExpires = body.subscriptionEndsAt !== undefined ? body.subscriptionEndsAt : body.expires_at;
    if (rawExpires !== undefined) {
      updateData.subscriptionEndsAt = rawExpires ? new Date(rawExpires) : null;
    }

    if (body.trialEndsAt !== undefined) {
      updateData.trialEndsAt = body.trialEndsAt ? new Date(body.trialEndsAt) : null;
    }
    if (body.namaPemilik !== undefined) {
      updateData.namaPemilik = sanitizeString(body.namaPemilik, 100);
    }
    if (body.email !== undefined) {
      const email = sanitizeString(body.email, 150);
      if (email && !isValidEmail(email)) {
        return NextResponse.json(
          { success: false, error: "Format email tidak valid" },
          { status: 400 }
        );
      }
      updateData.email = email;
    }
    if (body.noWa !== undefined) {
      updateData.noWa = sanitizeString(body.noWa, 30);
    }
    if (body.readOnlySince !== undefined) {
      updateData.readOnlySince = body.readOnlySince ? new Date(body.readOnlySince) : null;
    }

    const [updatedAccount] = await db
      .update(accounts)
      .set(updateData)
      .where(eq(accounts.id, id))
      .returning();

    if (!updatedAccount) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      account: updatedAccount,
    });
  } catch (error: any) {
    console.error("Admin accounts [id] error:", error);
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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-accounts-delete-${ip}`, { windowMs: 60000, maxRequests: 20 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const { user: adminUser } = await requireAdminSession();
    const { id: rawId } = await params;
    const id = sanitizeString(rawId, 100);
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Format ID akun tidak valid" },
        { status: 400 }
      );
    }

    // Resolve the ownerUserId, user role, and email for this accounts record
    const [targetAccount] = await db
      .select({
        ownerUserId: accounts.ownerUserId,
        userRole: user.role,
        userEmail: user.email,
      })
      .from(accounts)
      .innerJoin(user, eq(accounts.ownerUserId, user.id))
      .where(eq(accounts.id, id))
      .limit(1);

    if (!targetAccount) {
      return NextResponse.json(
        { success: false, error: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@kosly.id").toLowerCase();
    const isTargetAdmin =
      targetAccount.userRole === "admin" ||
      (targetAccount.userEmail && targetAccount.userEmail.toLowerCase() === adminEmail);

    // Prevent deleting super_admin accounts or currently logged-in admin's own account
    if (isTargetAdmin || targetAccount.ownerUserId === adminUser.id) {
      return NextResponse.json(
        { success: false, error: "Tidak dapat menghapus akun Super Admin." },
        { status: 403 }
      );
    }

    await db.transaction(async (tx) => {
      // Invalidate all active sessions for the target user
      await tx.delete(session).where(eq(session.userId, targetAccount.ownerUserId));
      // Delete the user — cascades to auth accounts, accounts, and all tenant data via FK
      await tx.delete(user).where(eq(user.id, targetAccount.ownerUserId));
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/admin/accounts/[id] error:", error);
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
