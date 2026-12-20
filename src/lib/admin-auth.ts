import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";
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
  const [storedUser] = await db
    .select({ id: user.id, email: user.email, role: user.role })
    .from(user)
    .where(eq(user.id, currentUser.id))
    .limit(1);

  if (!storedUser) {
    throw new Error("Unauthorized: Akun tidak ditemukan.");
  }

  const isEmailMatch = storedUser.email.trim().toLowerCase() === adminEmail;
  let role = storedUser.role;

  if (isEmailMatch && role !== "admin") {
    const [promotedUser] = await db
      .update(user)
      .set({ role: "admin", updatedAt: new Date() })
      .where(eq(user.id, storedUser.id))
      .returning({ role: user.role });
    role = promotedUser?.role || "admin";
  }

  if (!isEmailMatch && role !== "admin") {
    throw new Error("Forbidden: Akses khusus Super Admin.");
  }

  return {
    session: sessionData.session,
    user: {
      ...currentUser,
      email: storedUser.email,
      role,
    },
  };
}
