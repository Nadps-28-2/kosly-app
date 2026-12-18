import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export default async function DashboardRedirect() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (session?.user) {
      const user = session.user as any;
      if (user.emailVerified === false) {
        redirect(`/daftar?step=otp&email=${encodeURIComponent(user.email)}`);
      }
      const adminEmail = (process.env.ADMIN_EMAIL || "admin@kosly.id").trim().toLowerCase();
      const userEmail = (user.email || "").trim().toLowerCase();
      if (userEmail === adminEmail || user.role === "admin") {
        redirect("/admin");
      }
    }
  } catch (error: any) {
    if (error?.message?.includes("NEXT_REDIRECT")) throw error;
  }
  redirect("/");
}
