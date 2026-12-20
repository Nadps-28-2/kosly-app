import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  accounts,
  adminSettings,
  manualSubscriptionActivations,
  manualSubscriptionAuditLogs,
  user,
} from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireAdminSession } from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import {
  isValidEnum,
  isValidInteger,
  isValidStrictNumber,
  sanitizeString,
} from "@/lib/validation";

const ALLOWED_DURATIONS = [1, 3, 12] as const;
const ALLOWED_METHODS = ["manual", "whatsapp", "transfer"] as const;

class ManualSubscriptionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function addMonthsClamped(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ManualSubscriptionError("Format data tidak valid.", 400);
  }
  return body as Record<string, unknown>;
}

function errorResponse(error: unknown, route: string) {
  if (error instanceof ManualSubscriptionError) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof Error && error.message.includes("Unauthorized")) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 401 }
    );
  }
  if (error instanceof Error && error.message.includes("Forbidden")) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 403 }
    );
  }
  console.error(`${route} error:`, error);
  return NextResponse.json(
    { success: false, error: "Terjadi kesalahan internal pada server." },
    { status: 500 }
  );
}

async function checkRequestLimit(request: Request, operation: string) {
  const ip = await getClientIp(request);
  const result = checkRateLimit(`admin-manual-subscription-${operation}-${ip}`, {
    windowMs: 60000,
    maxRequests: operation === "read" ? 30 : 15,
  });
  if (!result.success) {
    throw new ManualSubscriptionError("Terlalu banyak permintaan.", 429);
  }
}

async function getAccountId(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new ManualSubscriptionError("Format ID akun tidak valid.", 400);
  }
  return id;
}

function dateEquals(left: Date | null, right: Date | null): boolean {
  return left?.getTime() === right?.getTime();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkRequestLimit(request, "read");
    await requireAdminSession();
    const accountId = await getAccountId(params);
    const [account] = await db
      .select({
        id: accounts.id,
        planStatus: accounts.planStatus,
        planName: accounts.planName,
        subscriptionEndsAt: accounts.subscriptionEndsAt,
        trialEndsAt: accounts.trialEndsAt,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);

    if (!account) {
      throw new ManualSubscriptionError("Akun pemilik kos tidak ditemukan.", 404);
    }

    const [activations, auditLogs, settings] = await Promise.all([
      db
        .select()
        .from(manualSubscriptionActivations)
        .where(eq(manualSubscriptionActivations.accountId, accountId))
        .orderBy(desc(manualSubscriptionActivations.createdAt)),
      db
        .select({
          id: manualSubscriptionAuditLogs.id,
          activationId: manualSubscriptionAuditLogs.activationId,
          action: manualSubscriptionAuditLogs.action,
          method: manualSubscriptionAuditLogs.method,
          amount: manualSubscriptionAuditLogs.amount,
          transferReference: manualSubscriptionAuditLogs.transferReference,
          reason: manualSubscriptionAuditLogs.reason,
          note: manualSubscriptionAuditLogs.note,
          previousEndsAt: manualSubscriptionAuditLogs.previousEndsAt,
          newEndsAt: manualSubscriptionAuditLogs.newEndsAt,
          metadata: manualSubscriptionAuditLogs.metadata,
          createdAt: manualSubscriptionAuditLogs.createdAt,
          adminName: user.name,
          adminEmail: user.email,
        })
        .from(manualSubscriptionAuditLogs)
        .leftJoin(user, eq(manualSubscriptionAuditLogs.adminUserId, user.id))
        .where(eq(manualSubscriptionAuditLogs.accountId, accountId))
        .orderBy(desc(manualSubscriptionAuditLogs.createdAt))
        .limit(100),
      db.select().from(adminSettings).limit(1),
    ]);

    const priceSettings = settings[0];
    return NextResponse.json(
      {
        success: true,
        account,
        activations,
        auditLogs,
        packagePrices: {
          1: Number(priceSettings?.monthlyPrice ?? 79000),
          3: Number(priceSettings?.quarterlyPrice ?? 210000),
          12: Number(priceSettings?.yearlyPrice ?? 750000),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error, "GET admin manual subscriptions");
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkRequestLimit(request, "write");
    const { user: adminUser } = await requireAdminSession();
    const accountId = await getAccountId(params);
    const body = parseBody(await request.json().catch(() => null));
    const durationMonths = body.durationMonths;
    if (
      !isValidInteger(durationMonths, 1, 12) ||
      !ALLOWED_DURATIONS.includes(Number(durationMonths) as (typeof ALLOWED_DURATIONS)[number])
    ) {
      throw new ManualSubscriptionError("Paket harus 1 bulan, 3 bulan, atau 1 tahun.", 400);
    }

    const method = body.method ?? "manual";
    if (!isValidEnum(method, ALLOWED_METHODS)) {
      throw new ManualSubscriptionError("Metode pembayaran manual tidak valid.", 400);
    }
    const reason = sanitizeString(body.reason, 1000);
    if (!reason) {
      throw new ManualSubscriptionError("Alasan aktivasi wajib diisi.", 400);
    }
    const note = sanitizeString(body.note, 2000) || null;
    const transferReference = sanitizeString(
      body.transferReference ?? body.reference,
      200
    ) || null;

    const [settings] = await db.select().from(adminSettings).limit(1);
    const defaultAmount =
      Number(durationMonths) === 1
        ? Number(settings?.monthlyPrice ?? 79000)
        : Number(durationMonths) === 3
          ? Number(settings?.quarterlyPrice ?? 210000)
          : Number(settings?.yearlyPrice ?? 750000);
    const rawAmount = body.amount === undefined ? defaultAmount : body.amount;
    if (!isValidStrictNumber(rawAmount, 0, 100000000)) {
      throw new ManualSubscriptionError("Nominal aktivasi tidak valid.", 400);
    }
    const amount = Number(rawAmount);

    const result = await db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .for("update")
        .limit(1);
      if (!account) {
        throw new ManualSubscriptionError("Akun pemilik kos tidak ditemukan.", 404);
      }

      const now = new Date();
      const subscriptionEnd = account.subscriptionEndsAt;
      const trialEnd =
        account.planStatus === "trial" &&
        account.trialEndsAt > now
          ? account.trialEndsAt
          : null;
      const startsAt =
        subscriptionEnd && subscriptionEnd > now
          ? subscriptionEnd
          : trialEnd || now;
      const endsAt = addMonthsClamped(startsAt, Number(durationMonths));
      const planName =
        Number(durationMonths) === 12
          ? "Kosly Pro 1 Tahun (Manual)"
          : `Kosly Pro ${durationMonths} Bulan (Manual)`;

      const [activation] = await tx
        .insert(manualSubscriptionActivations)
        .values({
          accountId,
          createdBy: adminUser.id,
          durationMonths: Number(durationMonths),
          amount: String(amount),
          method,
          transferReference,
          reason,
          note,
          startsAt,
          previousEndsAt: account.subscriptionEndsAt,
          previousPlanStatus: account.planStatus,
          previousPlanName: account.planName,
          previousReadOnlySince: account.readOnlySince,
          endsAt,
        })
        .returning();

      await tx
        .update(accounts)
        .set({
          planStatus: "active",
          planName,
          subscriptionEndsAt: endsAt,
          readOnlySince: null,
        })
        .where(eq(accounts.id, accountId));

      await tx.insert(manualSubscriptionAuditLogs).values({
        activationId: activation.id,
        accountId,
        adminUserId: adminUser.id,
        action: "created",
        method,
        amount: String(amount),
        transferReference,
        reason,
        note,
        previousEndsAt: account.subscriptionEndsAt,
        newEndsAt: endsAt,
        metadata: { durationMonths: Number(durationMonths), startsAt },
      });

      return { activation, account: { ...account, planStatus: "active", planName, subscriptionEndsAt: endsAt, readOnlySince: null } };
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "POST admin manual subscriptions");
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkRequestLimit(request, "write");
    const { user: adminUser } = await requireAdminSession();
    const accountId = await getAccountId(params);
    const body = parseBody(await request.json().catch(() => null));
    const activationId = sanitizeString(body.activationId, 100);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activationId)) {
      throw new ManualSubscriptionError("ID aktivasi tidak valid.", 400);
    }

    const rawAmount = body.amount;
    if (rawAmount !== undefined && !isValidStrictNumber(rawAmount, 0, 100000000)) {
      throw new ManualSubscriptionError("Nominal aktivasi tidak valid.", 400);
    }
    const amount = rawAmount === undefined ? undefined : Number(rawAmount);
    const method = body.method;
    if (method !== undefined && !isValidEnum(method, ALLOWED_METHODS)) {
      throw new ManualSubscriptionError("Metode pembayaran manual tidak valid.", 400);
    }
    const nextEndsAt =
      body.endsAt === undefined ? undefined : parseDate(body.endsAt);
    if (body.endsAt !== undefined && !nextEndsAt) {
      throw new ManualSubscriptionError("Tanggal berakhir tidak valid.", 400);
    }

    const result = await db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .for("update")
        .limit(1);
      if (!account) {
        throw new ManualSubscriptionError("Akun pemilik kos tidak ditemukan.", 404);
      }

      const [activation] = await tx
        .select()
        .from(manualSubscriptionActivations)
        .where(and(
          eq(manualSubscriptionActivations.id, activationId),
          eq(manualSubscriptionActivations.accountId, accountId)
        ))
        .for("update")
        .limit(1);
      if (!activation) {
        throw new ManualSubscriptionError("Aktivasi manual tidak ditemukan.", 404);
      }
      if (activation.status !== "active") {
        throw new ManualSubscriptionError("Aktivasi yang sudah dibatalkan tidak dapat diedit.", 409);
      }

      const endsAtWasProvided = nextEndsAt !== undefined;
      if (
        endsAtWasProvided &&
        !dateEquals(account.subscriptionEndsAt, activation.endsAt)
      ) {
        throw new ManualSubscriptionError(
          "Masa aktif akun sudah berubah setelah aktivasi ini. Koreksi kedaluwarsa ditolak agar tidak menimpa perpanjangan lain.",
          409
        );
      }

      const nextReason =
        body.reason === undefined
          ? activation.reason
          : sanitizeString(body.reason, 1000);
      if (!nextReason) {
        throw new ManualSubscriptionError("Alasan perubahan wajib diisi.", 400);
      }
      const nextNote =
        body.note === undefined ? activation.note : sanitizeString(body.note, 2000) || null;
      const nextReference =
        body.transferReference === undefined
          ? activation.transferReference
          : sanitizeString(body.transferReference, 200) || null;
      const nextAmount = amount === undefined ? Number(activation.amount) : amount;
      const nextMethod = method === undefined ? activation.method : method;
      const resultingEnd = nextEndsAt ?? activation.endsAt;

      const [updatedActivation] = await tx
        .update(manualSubscriptionActivations)
        .set({
          amount: String(nextAmount),
          method: nextMethod,
          transferReference: nextReference,
          reason: nextReason,
          note: nextNote,
          endsAt: resultingEnd,
          updatedAt: new Date(),
        })
        .where(eq(manualSubscriptionActivations.id, activationId))
        .returning();

      let updatedAccount = account;
      if (endsAtWasProvided) {
        const now = new Date();
        const stillActive = resultingEnd > now;
        const [savedAccount] = await tx
          .update(accounts)
          .set({
            subscriptionEndsAt: resultingEnd,
            planStatus: stillActive ? "active" : "read_only",
            readOnlySince: stillActive ? null : account.readOnlySince || now,
          })
          .where(eq(accounts.id, accountId))
          .returning();
        updatedAccount = savedAccount;
      }

      await tx.insert(manualSubscriptionAuditLogs).values({
        activationId,
        accountId,
        adminUserId: adminUser.id,
        action: "edited",
        method: nextMethod,
        amount: String(nextAmount),
        transferReference: nextReference,
        reason: nextReason,
        note: nextNote,
        previousEndsAt: activation.endsAt,
        newEndsAt: resultingEnd,
        metadata: {
          before: {
            amount: activation.amount,
            method: activation.method,
            transferReference: activation.transferReference,
            reason: activation.reason,
            note: activation.note,
            endsAt: activation.endsAt,
          },
          after: {
            amount: String(nextAmount),
            method: nextMethod,
            transferReference: nextReference,
            reason: nextReason,
            note: nextNote,
            endsAt: resultingEnd,
          },
        },
      });

      return { activation: updatedActivation, account: updatedAccount };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return errorResponse(error, "PATCH admin manual subscriptions");
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await checkRequestLimit(request, "write");
    const { user: adminUser } = await requireAdminSession();
    const accountId = await getAccountId(params);
    const body = parseBody(await request.json().catch(() => null));
    const activationId = sanitizeString(body.activationId, 100);
    const reason = sanitizeString(body.reason, 1000);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activationId)) {
      throw new ManualSubscriptionError("ID aktivasi tidak valid.", 400);
    }
    if (!reason) {
      throw new ManualSubscriptionError("Alasan pembatalan wajib diisi.", 400);
    }

    const result = await db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .for("update")
        .limit(1);
      if (!account) {
        throw new ManualSubscriptionError("Akun pemilik kos tidak ditemukan.", 404);
      }

      const [activation] = await tx
        .select()
        .from(manualSubscriptionActivations)
        .where(and(
          eq(manualSubscriptionActivations.id, activationId),
          eq(manualSubscriptionActivations.accountId, accountId)
        ))
        .for("update")
        .limit(1);
      if (!activation) {
        throw new ManualSubscriptionError("Aktivasi manual tidak ditemukan.", 404);
      }
      if (activation.status !== "active") {
        throw new ManualSubscriptionError("Aktivasi manual sudah dibatalkan.", 409);
      }

      const [latestActivation] = await tx
        .select({ id: manualSubscriptionActivations.id })
        .from(manualSubscriptionActivations)
        .where(and(
          eq(manualSubscriptionActivations.accountId, accountId),
          eq(manualSubscriptionActivations.status, "active")
        ))
        .orderBy(
          desc(manualSubscriptionActivations.createdAt),
          desc(manualSubscriptionActivations.id)
        )
        .limit(1);
      if (
        latestActivation?.id !== activation.id ||
        !dateEquals(account.subscriptionEndsAt, activation.endsAt)
      ) {
        throw new ManualSubscriptionError(
          "Aktivasi ini bukan lagi perubahan masa aktif terbaru. Batalkan aktivasi terbaru terlebih dahulu agar masa aktif tidak tertimpa.",
          409
        );
      }

      const now = new Date();
      const [revokedActivation] = await tx
        .update(manualSubscriptionActivations)
        .set({
          status: "revoked",
          revokedAt: now,
          revokedBy: adminUser.id,
          updatedAt: now,
        })
        .where(eq(manualSubscriptionActivations.id, activation.id))
        .returning();

      const previousStatus = activation.previousPlanStatus || "trial";
      const previousPaidPlanExpired =
        ["active", "aktif"].includes(previousStatus) &&
        (!activation.previousEndsAt || activation.previousEndsAt <= now);
      const restoredStatus = previousPaidPlanExpired ? "read_only" : previousStatus;
      const restoredReadOnlySince = previousPaidPlanExpired
        ? activation.previousReadOnlySince || now
        : activation.previousReadOnlySince;
      const [restoredAccount] = await tx
        .update(accounts)
        .set({
          planStatus: restoredStatus,
          planName: activation.previousPlanName,
          subscriptionEndsAt: activation.previousEndsAt,
          readOnlySince: restoredReadOnlySince,
        })
        .where(eq(accounts.id, accountId))
        .returning();

      await tx.insert(manualSubscriptionAuditLogs).values({
        activationId,
        accountId,
        adminUserId: adminUser.id,
        action: "revoked",
        method: activation.method,
        amount: activation.amount,
        transferReference: activation.transferReference,
        reason,
        note: activation.note,
        previousEndsAt: activation.endsAt,
        newEndsAt: activation.previousEndsAt,
        metadata: {
          durationMonths: activation.durationMonths,
          originalReason: activation.reason,
          revokedAt: now,
        },
      });

      return { activation: revokedActivation, account: restoredAccount };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return errorResponse(error, "DELETE admin manual subscriptions");
  }
}
