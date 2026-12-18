import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { db } from "@/db";
import { adminSettings, user } from "@/db/schema";
import { eq } from "drizzle-orm";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { sanitizeString, isValidNumber } from "@/lib/validation";

const MAX_ADMIN_PROFILE_IMAGE_CHARS = 2_800_000;

export async function GET(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-settings-get-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const adminSession = await requireAdminSession();
    const adminUserId = adminSession.user.id;

    // Fetch admin user details from DB
    const [dbUser] = await db
      .select()
      .from(user)
      .where(eq(user.id, adminUserId))
      .limit(1);

    // Fetch admin settings from DB
    let [settings] = await db.select().from(adminSettings).limit(1);

    if (!settings) {
      // Insert default settings if none exist
      const [newSettings] = await db
        .insert(adminSettings)
        .values({
          platformName: "Kosly SaaS",
          monthlyPrice: "79000",
          quarterlyPrice: "210000",
          yearlyPrice: "750000",
          trialDays: 7,
        })
        .returning();
      settings = newSettings;
    } else {
      let m = Number(settings.monthlyPrice);
      let q = Number(settings.quarterlyPrice);
      let y = Number(settings.yearlyPrice);
      if (m === 50000 || q === 140000 || y === 500000) {
        const [updated] = await db
          .update(adminSettings)
          .set({
            monthlyPrice: m === 50000 ? "79000" : settings.monthlyPrice,
            quarterlyPrice: q === 140000 ? "210000" : settings.quarterlyPrice,
            yearlyPrice: y === 500000 ? "750000" : settings.yearlyPrice,
          })
          .where(eq(adminSettings.id, settings.id))
          .returning();
        if (updated) settings = updated;
      }
    }

    return NextResponse.json({
      success: true,
      settings: {
        platformName: settings.platformName,
        monthlyPrice: settings.monthlyPrice,
        quarterlyPrice: settings.quarterlyPrice,
        yearlyPrice: settings.yearlyPrice,
        trialDays: settings.trialDays,
      },
      adminUser: {
        id: dbUser?.id || adminUserId,
        name: dbUser?.name || adminSession.user.name,
        email: dbUser?.email || adminSession.user.email,
        image: dbUser?.image || (adminSession.user as any)?.image || null,
      },
    });
  } catch (error: any) {
    console.error("Admin settings error:", error);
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

export async function PUT(request: Request) {
  try {
    const ip = await getClientIp(request);
    const rateCheck = checkRateLimit(`admin-settings-put-${ip}`, { windowMs: 60000, maxRequests: 20 });
    if (!rateCheck.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan" },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSec) } }
      );
    }

    const adminSession = await requireAdminSession();
    const adminUserId = adminSession.user.id;
    const body = await request.json().catch(() => ({}));

    if (typeof body.image === "string" && body.image.length > MAX_ADMIN_PROFILE_IMAGE_CHARS) {
      return NextResponse.json(
        { success: false, error: "Ukuran foto profil terlalu besar." },
        { status: 400 }
      );
    }

    const platformName = body.platformName !== undefined ? sanitizeString(body.platformName, 100) : undefined;
    const name = body.name !== undefined ? sanitizeString(body.name, 100) : undefined;
    const image = body.image !== undefined
      ? sanitizeString(body.image, MAX_ADMIN_PROFILE_IMAGE_CHARS)
      : undefined;

    if (body.monthlyPrice !== undefined && !isValidNumber(body.monthlyPrice, 0, 100000000)) {
      return NextResponse.json({ success: false, error: "Harga bulanan tidak valid" }, { status: 400 });
    }
    if (body.quarterlyPrice !== undefined && !isValidNumber(body.quarterlyPrice, 0, 100000000)) {
      return NextResponse.json({ success: false, error: "Harga kuartalan tidak valid" }, { status: 400 });
    }
    if (body.yearlyPrice !== undefined && !isValidNumber(body.yearlyPrice, 0, 100000000)) {
      return NextResponse.json({ success: false, error: "Harga tahunan tidak valid" }, { status: 400 });
    }
    if (body.trialDays !== undefined && !isValidNumber(body.trialDays, 1, 365)) {
      return NextResponse.json({ success: false, error: "Jumlah hari trial tidak valid (1-365)" }, { status: 400 });
    }

    const monthlyPrice = body.monthlyPrice !== undefined ? body.monthlyPrice : undefined;
    const quarterlyPrice = body.quarterlyPrice !== undefined ? body.quarterlyPrice : undefined;
    const yearlyPrice = body.yearlyPrice !== undefined ? body.yearlyPrice : undefined;
    const trialDays = body.trialDays !== undefined ? Number(body.trialDays) : undefined;

    // 1. Update admin user profile if provided
    const userUpdate: Record<string, any> = { updatedAt: new Date() };
    if (name !== undefined) userUpdate.name = name;
    if (image !== undefined) userUpdate.image = image;

    const [updatedUser] = await db
      .update(user)
      .set(userUpdate)
      .where(eq(user.id, adminUserId))
      .returning();

    // 2. Update or insert admin settings
    let [existingSettings] = await db.select().from(adminSettings).limit(1);

    const settingsData: Record<string, any> = {
      updatedAt: new Date(),
    };
    if (platformName !== undefined) settingsData.platformName = platformName;
    if (monthlyPrice !== undefined) settingsData.monthlyPrice = String(monthlyPrice);
    if (quarterlyPrice !== undefined) settingsData.quarterlyPrice = String(quarterlyPrice);
    if (yearlyPrice !== undefined) settingsData.yearlyPrice = String(yearlyPrice);
    if (trialDays !== undefined) settingsData.trialDays = trialDays;

    let savedSettings;
    if (existingSettings) {
      [savedSettings] = await db
        .update(adminSettings)
        .set(settingsData)
        .where(eq(adminSettings.id, existingSettings.id))
        .returning();
    } else {
      [savedSettings] = await db
        .insert(adminSettings)
        .values({
          platformName: platformName || "Kosly SaaS",
          monthlyPrice: String(monthlyPrice || "79000"),
          quarterlyPrice: String(quarterlyPrice || "210000"),
          yearlyPrice: String(yearlyPrice || "750000"),
          trialDays: trialDays || 7,
        })
        .returning();
    }

    return NextResponse.json({
      success: true,
      settings: {
        platformName: savedSettings.platformName,
        monthlyPrice: savedSettings.monthlyPrice,
        quarterlyPrice: savedSettings.quarterlyPrice,
        yearlyPrice: savedSettings.yearlyPrice,
        trialDays: savedSettings.trialDays,
      },
      adminUser: {
        id: updatedUser?.id || adminUserId,
        name: updatedUser?.name || name,
        email: updatedUser?.email || adminSession.user.email,
        image: updatedUser?.image || image || null,
      },
    });
  } catch (error: any) {
    console.error("PUT /api/admin/settings error:", error);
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
