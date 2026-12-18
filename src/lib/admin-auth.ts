import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user, accounts } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function requireAdminSession() {
  const sessionData = await auth.api.getSession({
    headers: await headers(),
  });

  if (
    !sessionData ||
    !sessionData.user ||
    (sessionData.session?.expiresAt &&
      new Date(sessionData.session.expiresAt) <= new Date())
  ) {
    throw new Error("Unauthorized: Silakan masuk terlebih dahulu.");
  }

  const currentUser = sessionData.user;
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@kosly.id").trim().toLowerCase();
  const userEmail = (currentUser.email || "").trim().toLowerCase();

  const isEmailMatch = userEmail === adminEmail;
  const isRoleAdmin = (currentUser as any).role === "admin";

  // Check account status if not super admin email
  if (!isEmailMatch) {
    const [acc] = await db
      .select({ planStatus: accounts.planStatus })
      .from(accounts)
      .where(eq(accounts.ownerUserId, currentUser.id))
      .limit(1);

    if (acc && acc.planStatus === "suspended") {
      throw new Error("Forbidden: Akun Anda telah ditangguhkan.");
    }
  }

  if (isEmailMatch && !isRoleAdmin) {
    // Automatically promote user matching ADMIN_EMAIL to admin role
    await db
      .update(user)
      .set({ role: "admin", updatedAt: new Date() })
      .where(eq(user.id, currentUser.id));

    (currentUser as any).role = "admin";
  }

  if (isEmailMatch || (currentUser as any).role === "admin") {
    return {
      session: sessionData.session,
      user: currentUser,
    };
  }

  throw new Error("Forbidden: Akses khusus Super Admin.");
}
