import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { ensureAccountForUser, getAuth } from "@/lib/auth";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const database = getDb();
    const auth = getAuth(database);
    const sessionData = await auth.api.getSession({
      headers: await headers(),
    });
    if (!sessionData || !sessionData.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const currentUser = sessionData.user as any;
    if (currentUser.emailVerified === false) {
      return NextResponse.json(
        { success: false, error: "Email belum diverifikasi. Silakan verifikasi OTP terlebih dahulu.", code: "EMAIL_NOT_VERIFIED" },
        { status: 403 }
      );
    }
    try {
      await ensureAccountForUser(currentUser.id, currentUser.name, currentUser.email, database);
    } catch (e) {
      // ignore
    }

    const adminEmail = (process.env.ADMIN_EMAIL || "admin@kosly.id").trim().toLowerCase();
    const userEmail = (currentUser.email || "").trim().toLowerCase();
    const [dbUser] = await database
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, currentUser.id))
      .limit(1);
    const dbRole = dbUser?.role || currentUser.role;
    const isEmailMatch = userEmail === adminEmail;
    const isRoleAdmin = dbRole === "admin";

    if (isEmailMatch && !isRoleAdmin) {
      // Automatically promote user matching ADMIN_EMAIL to admin role
      await database
        .update(user)
        .set({ role: "admin", updatedAt: new Date() })
        .where(eq(user.id, currentUser.id));
      currentUser.role = "admin";
    }

    const isAdmin = isEmailMatch || dbRole === "admin";

    return NextResponse.json({
      success: true,
      user: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        role: isAdmin ? "admin" : dbRole,
        isAdmin,
      },
    });
  } catch (error: any) {
    console.error("GET /api/auth/session-role error:", error);
    return NextResponse.json({ success: false, error: "Terjadi kesalahan internal pada server" }, { status: 500 });
  }
}
