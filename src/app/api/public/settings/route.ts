import { NextResponse } from "next/server";
import { db } from "@/db";
import { adminSettings } from "@/db/schema";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function GET() {
  const ip = await getClientIp();
  const rateCheck = checkRateLimit(`public-settings-${ip}`, { windowMs: 60000, maxRequests: 60 });
  if (!rateCheck.success) {
    return NextResponse.json(
      { success: false, error: "Terlalu banyak permintaan" },
      { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
    );
  }

  const [settings] = await db.select().from(adminSettings).limit(1);
  return NextResponse.json({
    success: true,
    settings: {
      platformName: settings?.platformName ?? "Kosly SaaS",
      monthlyPrice: Number(settings?.monthlyPrice ?? 79000),
      quarterlyPrice: Number(settings?.quarterlyPrice ?? 210000),
      yearlyPrice: Number(settings?.yearlyPrice ?? 750000),
      trialDays: settings?.trialDays ?? 7,
    },
    trialDays: settings?.trialDays ?? 7,
  });
}
