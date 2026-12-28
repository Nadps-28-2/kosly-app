import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getDb, schema } from "@/db";

function passwordError(password: string): string | null {
  if (password.length < 8) return "Password baru minimal 8 karakter.";
  if (!/[a-z]/.test(password)) return "Password baru harus mengandung huruf kecil.";
  if (!/[A-Z]/.test(password)) return "Password baru harus mengandung huruf besar.";
  if (!/[0-9]/.test(password)) return "Password baru harus mengandung angka.";
  return null;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  const revokeOtherSessions = body.revokeOtherSessions === true;

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ success: false, error: "Password lama dan password baru wajib diisi." }, { status: 400 });
  }

  const complexityError = passwordError(newPassword);
  if (complexityError) {
    return NextResponse.json({ success: false, error: complexityError }, { status: 400 });
  }

  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "Sesi tidak valid. Silakan masuk kembali." }, { status: 401 });
    }

    const database = getDb();
    const [credentialAccount] = await database
      .select()
      .from(schema.account)
      .where(and(
        eq(schema.account.userId, session.user.id),
        eq(schema.account.providerId, "credential")
      ))
      .limit(1);

    if (!credentialAccount?.password) {
      return NextResponse.json({ success: false, error: "Akun ini belum memiliki password credential." }, { status: 400 });
    }

    const authContext = await (auth as any).$context;
    const isSamePassword = await authContext.password.verify({
      hash: credentialAccount.password,
      password: newPassword,
    });
    if (isSamePassword) {
      return NextResponse.json({ success: false, error: "Password baru tidak boleh sama dengan password lama." }, { status: 400 });
    }

    await auth.api.changePassword({
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions,
      },
      headers: request.headers,
    });

    await database.insert(schema.accountSecurityAuditLogs).values({
      userId: session.user.id,
      action: "password_change",
      oldEmail: session.user.email,
      newEmail: session.user.email,
      metadata: { revokeOtherSessions },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    const message =
      error?.body?.message ||
      error?.message ||
      "Password lama tidak sesuai atau perubahan password gagal.";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
