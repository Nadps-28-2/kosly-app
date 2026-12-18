import { requireAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  try {
    await requireAdminSession();
  } catch (error: any) {
    const msg = error?.message || "";
    if (msg.includes("Unauthorized")) {
      redirect("/masuk?expired=1");
    } else {
      redirect("/");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      {children}
    </div>
  );
}
