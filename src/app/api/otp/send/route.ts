import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { auth } from "@/lib/auth";
import { getClientIp, checkRateLimit } from "@/lib/rateLimit";
import { maskEmailAddress, sendOtpEmail } from "@/lib/mailer";

const OTP_FLOWS = ["email-verification", "forget-password"] as const;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 3;

function logOtpRequestFailure({
  flow,
  email,
  provider,
  providerStatus,
  errorCode,
}: {
  flow: string;
  email: string;
  provider: string;
  providerStatus: number | null;
  errorCode: string;
}) {
  console.error(
    "[OTP_EMAIL]",
    JSON.stringify({
      event: "otp_email_request_failed",
      flow,
      email: maskEmailAddress(email),
      provider,
      providerStatus,
      providerId: null,
      errorCode,
    })
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, code: "INVALID_REQUEST", message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { success: false, code: "INVALID_REQUEST", message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const rawEmail =
    "email" in body && typeof body.email === "string" ? body.email : "";
  const email = rawEmail.trim().toLowerCase();
  const rawFlow = "type" in body ? body.type : null;
  const flow = typeof rawFlow === "string" ? rawFlow : "unknown";
  const otpFlow = OTP_FLOWS.find((candidate) => candidate === rawFlow);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !otpFlow) {
    return NextResponse.json(
      { success: false, code: "INVALID_OTP_REQUEST", message: "Email atau jenis OTP tidak valid." },
      { status: 400 }
    );
  }

  try {
    const ip = await getClientIp(request);
    const ipLimit = checkRateLimit(`otp-send-ip:${ip}`, {
      windowMs: RATE_LIMIT_WINDOW_MS,
      maxRequests: RATE_LIMIT_MAX_REQUESTS,
    });
    const emailLimit = checkRateLimit(`otp-send-email:${email}`, {
      windowMs: RATE_LIMIT_WINDOW_MS,
      maxRequests: RATE_LIMIT_MAX_REQUESTS,
    });
    if (!ipLimit.success || !emailLimit.success) {
      const retryAfterSec = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
      console.warn(
        "[OTP_EMAIL]",
        JSON.stringify({
          event: "otp_email_rate_limited",
          flow: otpFlow,
          email: maskEmailAddress(email),
          provider: "rate-limit",
          providerStatus: 429,
          providerId: null,
          retryAfterSec,
        })
      );
      return NextResponse.json(
        { success: false, code: "OTP_RATE_LIMITED", message: "Terlalu banyak permintaan OTP. Coba lagi nanti." },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    const database = getDb();
    const [existingUser] = await database
      .select({ email: schema.user.email })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);

    if (!existingUser) {
      return NextResponse.json({ success: true });
    }

    let otp: string;
    try {
      // The Better Auth send endpoint swallows callback errors; create the stored OTP here so delivery can control this response.
      otp = await auth.api.createVerificationOTP({
        body: { email, type: otpFlow },
        headers: request.headers,
      });
    } catch {
      logOtpRequestFailure({
        flow: otpFlow,
        email,
        provider: "better-auth",
        providerStatus: null,
        errorCode: "otp_generation_failed",
      });
      return NextResponse.json(
        { success: false, code: "OTP_GENERATION_FAILED", message: "Kode OTP gagal dibuat. Coba lagi nanti." },
        { status: 500 }
      );
    }

    try {
      await sendOtpEmail({ email: existingUser.email, otp, type: otpFlow });
    } catch {
      return NextResponse.json(
        { success: false, code: "OTP_DELIVERY_FAILED", message: "Email OTP gagal dikirim. Coba lagi nanti." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    logOtpRequestFailure({
      flow: otpFlow,
      email,
      provider: "server",
      providerStatus: null,
      errorCode: "otp_request_failed",
    });
    return NextResponse.json(
      { success: false, code: "OTP_REQUEST_FAILED", message: "Permintaan OTP gagal diproses." },
      { status: 500 }
    );
  }
}
