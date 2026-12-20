import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/db";
import {
  accounts,
  invoices,
  managedInvoices,
  maintenanceNotes,
  payments,
  properties,
  rooms,
  tenants,
} from "@/db/schema";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { deriveRoomStatuses } from "@/lib/room-status";
import { isDueDateWithinCycle } from "@/lib/due-date";
import type {
  InvoiceRecord,
  LeaseDurationMonths,
  ManagedInvoice,
  MaintenanceNote,
  OnboardingChecklist,
  PaymentRecord,
  RoomRecord,
  TenantRecord,
} from "@/types/kosly";

type DataSnapshot = {
  rooms: RoomRecord[];
  tenants: TenantRecord[];
  invoices: InvoiceRecord[];
  managedInvoices: ManagedInvoice[];
  payments: PaymentRecord[];
  maintenanceNotes: MaintenanceNote[];
};

type DataDelta = {
  records: DataSnapshot;
  deleted: Partial<Record<keyof DataSnapshot, string[]>>;
};

type RequestTimings = {
  startedAt: number;
  auth?: number;
  owner?: number;
  data?: number;
  mutation?: number;
};

class RequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function requiredUuid(value: unknown, field: string): string {
  if (!isUuid(value)) {
    throw new RequestError(`ID ${field} harus berupa UUID yang valid.`, 400);
  }
  return value;
}

function isTemporaryRecordId(tableName: string, id: string): boolean {
  const patterns: Record<string, RegExp> = {
    rooms: /^(room|r)-[a-zA-Z0-9_-]+$/,
    tenants: /^(ten|tenant|t)-[a-zA-Z0-9_-]+$/,
    invoices: /^inv-[a-zA-Z0-9_-]+$/,
    managed_invoices: /^minv-[a-zA-Z0-9_-]+$/,
    payments: /^pay-[a-zA-Z0-9_-]+$/,
    maintenance_notes: /^mnt-[a-zA-Z0-9_-]+$/,
  };
  return patterns[tableName]?.test(id) ?? false;
}

function emptySnapshot(): DataSnapshot {
  return {
    rooms: [],
    tenants: [],
    invoices: [],
    managedInvoices: [],
    payments: [],
    maintenanceNotes: [],
  };
}

function jsonWithTimings(
  body: unknown,
  timings: RequestTimings,
  status = 200
) {
  const entries = [
    timings.auth === undefined ? null : `auth;dur=${timings.auth.toFixed(1)}`,
    timings.owner === undefined ? null : `owner;dur=${timings.owner.toFixed(1)}`,
    timings.data === undefined ? null : `data;dur=${timings.data.toFixed(1)}`,
    timings.mutation === undefined ? null : `mutation;dur=${timings.mutation.toFixed(1)}`,
    `total;dur=${(performance.now() - timings.startedAt).toFixed(1)}`,
  ].filter(Boolean);
  return NextResponse.json(body, {
    status,
    headers: { "Server-Timing": entries.join(", ") },
  });
}

function recordList(value: unknown, key: string): Record<string, unknown>[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 1000) {
    throw new RequestError(`Data ${key} tidak valid.`, 400);
  }
  if (value.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new RequestError(`Format data ${key} tidak valid.`, 400);
  }
  return value as Record<string, unknown>[];
}

function requiredText(row: Record<string, unknown>, key: string, maxLength = 5000): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new RequestError(`Field ${key} tidak valid.`, 400);
  }
  return value.trim();
}

function optionalText(row: Record<string, unknown>, key: string, maxLength = 5000): string | null {
  const value = row[key];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > maxLength) {
    throw new RequestError(`Field ${key} tidak valid.`, 400);
  }
  return value;
}

function numericValue(row: Record<string, unknown>, key: string, optional = false): number | null {
  const value = row[key];
  if (optional && (value === undefined || value === null || value === "")) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new RequestError(`Field ${key} harus berupa angka nol atau lebih.`, 400);
  }
  return number;
}

function dateValue(row: Record<string, unknown>, key: string, optional = false): string | null {
  const value = row[key];
  if (optional && (value === undefined || value === null || value === "")) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RequestError(`Field ${key} harus berformat YYYY-MM-DD.`, 400);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new RequestError(`Field ${key} bukan tanggal kalender yang valid.`, 400);
  }
  return value;
}

function dayOfMonth(row: Record<string, unknown>): number {
  const value = numericValue(row, "hariJatuhTempo");
  if (!Number.isInteger(value) || value! < 1 || value! > 31) {
    throw new RequestError("Field hariJatuhTempo harus berupa bilangan 1-31.", 400);
  }
  return value!;
}

function leaseDurationValue(value: unknown): LeaseDurationMonths {
  if (value === undefined || value === null || value === "") return 1;
  const months = Number(value);
  if (months === 1 || months === 3 || months === 6 || months === 12) return months;
  throw new RequestError("Durasi sewa harus 1, 3, 6, atau 12 bulan.", 400);
}

function onboardingValue(value: unknown): OnboardingChecklist {
  const keys: (keyof OnboardingChecklist)[] = [
    "isiNamaKos",
    "tambahKamar",
    "tambahPenghuni",
    "lihatTagihanPertama",
    "dismissed",
  ];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RequestError("Status onboarding tidak valid.", 400);
  }
  const record = value as Record<string, unknown>;
  if (keys.some((key) => typeof record[key] !== "boolean")) {
    throw new RequestError("Status onboarding tidak valid.", 400);
  }
  return {
    isiNamaKos: record.isiNamaKos as boolean,
    tambahKamar: record.tambahKamar as boolean,
    tambahPenghuni: record.tambahPenghuni as boolean,
    lihatTagihanPertama: record.lihatTagihanPertama as boolean,
    dismissed: record.dismissed as boolean,
  };
}

function relationId(
  map: Map<string, string>,
  sourceId: unknown,
  field: string
): string {
  if (typeof sourceId !== "string" || !map.has(sourceId)) {
    throw new RequestError(`Relasi ${field} tidak ditemukan pada akun ini.`, 400);
  }
  return map.get(sourceId)!;
}

async function deterministicUuid(seed: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed))
  );
  const bytes = Array.from(digest.slice(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function mapRecordIds(
  records: Record<string, unknown>[],
  existingIds: Set<string>,
  propertyId: string,
  tableName: string
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const record of records) {
    const sourceId = requiredText(record, "id", 200);
    if (!result.has(sourceId)) {
      if (existingIds.has(sourceId) || isUuid(sourceId)) {
        result.set(sourceId, sourceId);
      } else if (isTemporaryRecordId(tableName, sourceId)) {
        result.set(
          sourceId,
          await deterministicUuid(`${propertyId}:${tableName}:${sourceId}`)
        );
      } else {
        throw new RequestError(`ID ${tableName} tidak valid.`, 400);
      }
    }
  }
  return result;
}

function addExistingIds(map: Map<string, string>, ids: string[]) {
  for (const id of ids) map.set(id, id);
}

function submittedIdMappings(
  map: Map<string, string>,
  records: Record<string, unknown>[]
): Record<string, string> {
  return Object.fromEntries(
    records.map((record) => {
      const sourceId = requiredText(record, "id", 200);
      return [sourceId, relationId(map, sourceId, "id")];
    })
  );
}

function asDate(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

function roomRecord(room: typeof rooms.$inferSelect): RoomRecord {
  return {
    id: room.id,
    nomor: room.nomor,
    harga: Number(room.harga),
    status: room.status as RoomRecord["status"],
    catatan: room.catatan ?? undefined,
  };
}

function tenantRecord(tenant: typeof tenants.$inferSelect): TenantRecord {
  return {
    id: tenant.id,
    roomId: tenant.roomId,
    nama: tenant.nama,
    noWa: tenant.noWa,
    tglMasuk: asDate(tenant.tglMasuk),
    hariJatuhTempo: tenant.hariJatuhTempo,
    durasiSewaDefault: tenant.durasiSewaDefault as LeaseDurationMonths,
    tglKeluar: tenant.tglKeluar ? asDate(tenant.tglKeluar) : null,
    catatan: tenant.catatan ?? undefined,
  };
}

function managedInvoiceRecord(
  invoice: typeof managedInvoices.$inferSelect
): ManagedInvoice {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    tenantId: invoice.tenantId,
    roomId: invoice.roomId,
    periode: invoice.periode,
    siklusSewa: invoice.siklusSewa as ManagedInvoice["siklusSewa"],
    hargaSewaDasar: Number(invoice.hargaSewaDasar),
    biayaTambahanLabel: invoice.biayaTambahanLabel ?? undefined,
    biayaTambahan: Number(invoice.biayaTambahan),
    diskon: Number(invoice.diskon),
    denda: Math.max(
      0,
      Number(invoice.totalTagihan) -
        Number(invoice.hargaSewaDasar) -
        Number(invoice.biayaTambahan) +
        Number(invoice.diskon)
    ),
    totalTagihan: Number(invoice.totalTagihan),
    jatuhTempo: asDate(invoice.jatuhTempo),
    status: invoice.receiptNumber
      ? "LUNAS"
      : invoice.status as ManagedInvoice["status"],
    receipt: invoice.receiptNumber
      ? {
          receiptNumber: invoice.receiptNumber,
          tanggalBayar: asDate(invoice.receiptTanggalBayar),
          metode: (invoice.receiptMetode || "Tunai") as NonNullable<ManagedInvoice["receipt"]>["metode"],
          nominalDibayar: Number(invoice.receiptNominal ?? invoice.totalTagihan),
        }
      : null,
  };
}

function maintenanceRecord(
  note: typeof maintenanceNotes.$inferSelect
): MaintenanceNote {
  return {
    id: note.id,
    roomId: note.roomId,
    lokasiLabel: note.lokasiLabel,
    judul: note.judul,
    deskripsi: note.deskripsi,
    tanggalDilaporkan: asDate(note.tanggalDilaporkan),
    status: note.status as MaintenanceNote["status"],
    biaya: note.biaya === null ? null : Number(note.biaya),
    fotoUrl: note.fotoUrl,
    fotoNama: note.fotoNama,
  };
}

async function getOwnerProperty(
  database: ReturnType<typeof getDb>,
  timings?: RequestTimings
) {
  const authStartedAt = performance.now();
  const sessionData = await getAuth(database).api.getSession({
    headers: await headers(),
  });
  if (timings) timings.auth = performance.now() - authStartedAt;
  if (!sessionData?.user) {
    throw new RequestError("Silakan masuk terlebih dahulu.", 401);
  }

  const ownerStartedAt = performance.now();
  const [owner] = await database
    .select({ accountId: accounts.id, property: properties })
    .from(accounts)
    .leftJoin(properties, eq(properties.accountId, accounts.id))
    .where(eq(accounts.ownerUserId, sessionData.user.id))
    .limit(1);
  if (timings) timings.owner = performance.now() - ownerStartedAt;
  if (!owner) throw new RequestError("Akun kos tidak ditemukan.", 404);
  if (!owner.property) throw new RequestError("Properti kos belum dibuat.", 404);

  return owner.property;
}

async function readSnapshot(
  database: ReturnType<typeof getDb>,
  propertyId: string,
  timings?: RequestTimings
): Promise<DataSnapshot> {
  const startedAt = performance.now();
  const [
    roomRows,
    tenantResults,
    invoiceResults,
    managedResults,
    maintenanceRows,
    paymentResults,
  ] = await Promise.all([
    database.select().from(rooms).where(eq(rooms.propertyId, propertyId)),
    database
      .select({ tenant: tenants })
      .from(tenants)
      .innerJoin(rooms, eq(tenants.roomId, rooms.id))
      .where(eq(rooms.propertyId, propertyId)),
    database
      .select({ invoice: invoices })
      .from(invoices)
      .innerJoin(tenants, eq(invoices.tenantId, tenants.id))
      .innerJoin(rooms, eq(tenants.roomId, rooms.id))
      .where(eq(rooms.propertyId, propertyId)),
    database
      .select({ invoice: managedInvoices })
      .from(managedInvoices)
      .innerJoin(tenants, eq(managedInvoices.tenantId, tenants.id))
      .innerJoin(rooms, eq(tenants.roomId, rooms.id))
      .where(eq(rooms.propertyId, propertyId)),
    database.select().from(maintenanceNotes).where(eq(maintenanceNotes.propertyId, propertyId)),
    database
      .select({ payment: payments })
      .from(payments)
      .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
      .innerJoin(tenants, eq(invoices.tenantId, tenants.id))
      .innerJoin(rooms, eq(tenants.roomId, rooms.id))
      .where(eq(rooms.propertyId, propertyId)),
  ]);
  const tenantRows = tenantResults.map(({ tenant }) => tenant);
  const invoiceRows = invoiceResults.map(({ invoice }) => invoice);
  const managedRows = managedResults.map(({ invoice }) => invoice);
  const paymentRows = paymentResults.map(({ payment }) => payment);
  const roomRecords = deriveRoomStatuses(
    roomRows.map((room) => ({
      id: room.id,
      nomor: room.nomor,
      harga: Number(room.harga),
      status: room.status as RoomRecord["status"],
      catatan: room.catatan ?? undefined,
    })),
    tenantRows.map((tenant) => ({
      id: tenant.id,
      roomId: tenant.roomId,
      nama: tenant.nama,
      noWa: tenant.noWa,
      tglMasuk: asDate(tenant.tglMasuk),
      hariJatuhTempo: tenant.hariJatuhTempo,
      durasiSewaDefault: tenant.durasiSewaDefault as LeaseDurationMonths,
      tglKeluar: tenant.tglKeluar ? asDate(tenant.tglKeluar) : null,
      catatan: tenant.catatan ?? undefined,
    })),
    maintenanceRows.map((note) => ({
      id: note.id,
      roomId: note.roomId,
      lokasiLabel: note.lokasiLabel,
      judul: note.judul,
      deskripsi: note.deskripsi,
      tanggalDilaporkan: asDate(note.tanggalDilaporkan),
      status: note.status as MaintenanceNote["status"],
      biaya: note.biaya === null ? null : Number(note.biaya),
      fotoUrl: note.fotoUrl,
      fotoNama: note.fotoNama,
    }))
  );

  const paymentsByInvoice = new Map<string, PaymentRecord>();
  for (const payment of paymentRows) {
    paymentsByInvoice.set(payment.invoiceId, {
      id: payment.id,
      invoiceId: payment.invoiceId,
      tanggalBayar: asDate(payment.tanggalBayar),
      nominal: Number(payment.nominal),
      metode: payment.metode as PaymentRecord["metode"],
      buktiUrl: payment.buktiUrl,
      buktiNama: payment.buktiNama,
    });
  }

  const snapshot = {
    rooms: roomRecords,
    tenants: tenantRows.map((tenant) => ({
      id: tenant.id,
      roomId: tenant.roomId,
      nama: tenant.nama,
      noWa: tenant.noWa,
      tglMasuk: asDate(tenant.tglMasuk),
      hariJatuhTempo: tenant.hariJatuhTempo,
      durasiSewaDefault: tenant.durasiSewaDefault as LeaseDurationMonths,
      tglKeluar: tenant.tglKeluar ? asDate(tenant.tglKeluar) : null,
      catatan: tenant.catatan ?? undefined,
    })),
    invoices: invoiceRows.map((invoice) => {
      const payment = paymentsByInvoice.get(invoice.id) ?? null;
      return {
        id: invoice.id,
        tenantId: invoice.tenantId,
        roomId: invoice.roomId,
        periode: invoice.periode,
        nominalSewa: Number(invoice.nominalSewa),
        denda: Number(invoice.denda),
        dendaDisesuaikanManual: invoice.dendaDisesuaikanManual,
        jatuhTempo: asDate(invoice.jatuhTempo),
        status: payment ? "lunas" : invoice.status as InvoiceRecord["status"],
        catatanPenyesuaian: invoice.catatanPenyesuaian ?? undefined,
        payment,
      };
    }),
    managedInvoices: managedRows.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      tenantId: invoice.tenantId,
      roomId: invoice.roomId,
      periode: invoice.periode,
      siklusSewa: invoice.siklusSewa as ManagedInvoice["siklusSewa"],
      hargaSewaDasar: Number(invoice.hargaSewaDasar),
      biayaTambahanLabel: invoice.biayaTambahanLabel ?? undefined,
      biayaTambahan: Number(invoice.biayaTambahan),
      diskon: Number(invoice.diskon),
      denda: Math.max(
        0,
        Number(invoice.totalTagihan) -
          Number(invoice.hargaSewaDasar) -
          Number(invoice.biayaTambahan) +
          Number(invoice.diskon)
      ),
      totalTagihan: Number(invoice.totalTagihan),
      jatuhTempo: asDate(invoice.jatuhTempo),
      status: invoice.receiptNumber
        ? "LUNAS"
        : invoice.status as ManagedInvoice["status"],
      receipt: invoice.receiptNumber
        ? {
            receiptNumber: invoice.receiptNumber,
            tanggalBayar: asDate(invoice.receiptTanggalBayar),
            metode: (invoice.receiptMetode || "Tunai") as NonNullable<ManagedInvoice["receipt"]>["metode"],
            nominalDibayar: Number(invoice.receiptNominal ?? invoice.totalTagihan),
          }
        : null,
    })),
    payments: Array.from(paymentsByInvoice.values()),
    maintenanceNotes: maintenanceRows.map((note) => ({
      id: note.id,
      roomId: note.roomId,
      lokasiLabel: note.lokasiLabel,
      judul: note.judul,
      deskripsi: note.deskripsi,
      tanggalDilaporkan: asDate(note.tanggalDilaporkan),
      status: note.status as MaintenanceNote["status"],
      biaya: note.biaya === null ? null : Number(note.biaya),
      fotoUrl: note.fotoUrl,
      fotoNama: note.fotoNama,
    })),
  };
  if (timings) timings.data = performance.now() - startedAt;
  return snapshot;
}

function respondError(
  error: unknown,
  operation: string,
  timings?: RequestTimings
) {
  if (error instanceof RequestError) {
    const body = { success: false, error: error.message };
    return timings
      ? jsonWithTimings(body, timings, error.status)
      : NextResponse.json(body, { status: error.status });
  }
  console.error(`${operation} /api/data error:`, error);
  const body = { success: false, error: "Terjadi kesalahan saat menyimpan atau memuat data." };
  return timings
    ? jsonWithTimings(body, timings, 500)
    : NextResponse.json(body, { status: 500 });
}

export async function GET(request: Request) {
  const timings: RequestTimings = { startedAt: performance.now() };
  try {
    const ip = await getClientIp(request);
    const rateLimit = checkRateLimit(`data-get-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
      );
    }

    const database = getDb();
    const property = await getOwnerProperty(database, timings);
    const records = await readSnapshot(database, property.id, timings);
    return jsonWithTimings({
      success: true,
      data: {
        ...records,
        onboarding: property.onboarding as OnboardingChecklist,
        property: {
          namaKos: property.namaKos,
          alamat: property.alamat,
          tanggalJatuhTempoDefault: property.tanggalJatuhTempoDefault,
          modeJatuhTempo: property.modeJatuhTempo,
          theme: property.theme,
          infoRekening: property.infoRekening,
          aturanDenda: property.aturanDenda,
          templateWa: property.templateWa,
        },
      },
    }, timings);
  } catch (error) {
    return respondError(error, "GET", timings);
  }
}

export async function POST(request: Request) {
  const timings: RequestTimings = { startedAt: performance.now() };
  try {
    const ip = await getClientIp(request);
    const rateLimit = checkRateLimit(`data-post-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      throw new RequestError("Isi permintaan bukan JSON yang valid.", 400);
    }
    const data = body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new RequestError("Data yang dikirim tidak valid.", 400);
    }
    const snapshot = data as Record<string, unknown>;
    const roomInput = recordList(snapshot.rooms, "rooms");
    const tenantInput = recordList(snapshot.tenants, "tenants");
    const invoiceInput = recordList(snapshot.invoices, "invoices");
    const managedInput = recordList(snapshot.managedInvoices, "managedInvoices");
    const maintenanceInput = recordList(snapshot.maintenanceNotes, "maintenanceNotes");
    const submittedOnboarding = snapshot.onboarding === undefined
      ? null
      : onboardingValue(snapshot.onboarding);
    const includeSnapshot = body.includeSnapshot === true;

    const database = getDb();
    const property = await getOwnerProperty(database, timings);
    const idMaps: Record<string, Record<string, string>> = {};
    let responseRecords = emptySnapshot();
    let responseOnboarding = property.onboarding as OnboardingChecklist;
    const mutationStartedAt = performance.now();

    await database.transaction(async (tx) => {
      const roomIdCandidates = Array.from(new Set([
        ...roomInput.map((row) => requiredText(row, "id", 200)),
        ...tenantInput.map((row) => requiredText(row, "roomId", 200)),
        ...invoiceInput.map((row) => requiredText(row, "roomId", 200)),
        ...managedInput.map((row) => requiredText(row, "roomId", 200)),
        ...maintenanceInput.flatMap((row) =>
          typeof row.roomId === "string" ? [row.roomId] : []
        ),
      ]));
      const currentRooms = roomIdCandidates.some(isUuid)
        ? await tx
            .select({ id: rooms.id })
            .from(rooms)
            .where(and(
              eq(rooms.propertyId, property.id),
              inArray(rooms.id, roomIdCandidates.filter(isUuid))
            ))
        : [];
      const roomMap = await mapRecordIds(
        roomInput,
        new Set(currentRooms.map((row) => row.id)),
        property.id,
        "rooms"
      );
      addExistingIds(roomMap, currentRooms.map((row) => row.id));
      idMaps.rooms = submittedIdMappings(roomMap, roomInput);

      const roomValues = roomInput.map((row) => ({
        id: relationId(roomMap, row.id, "room.id"),
        propertyId: property.id,
        nomor: requiredText(row, "nomor", 100),
        harga: String(numericValue(row, "harga")!),
        status: requiredText(row, "status", 30),
        catatan: optionalText(row, "catatan", 2000),
      }));
      if (roomValues.length) {
        await tx.insert(rooms).values(roomValues).onConflictDoNothing();
      }

      const tenantIdCandidates = Array.from(new Set([
        ...tenantInput.map((row) => requiredText(row, "id", 200)),
        ...invoiceInput.map((row) => requiredText(row, "tenantId", 200)),
        ...managedInput.map((row) => requiredText(row, "tenantId", 200)),
      ]));
      const currentTenants = tenantIdCandidates.some(isUuid)
        ? await tx
            .select({ id: tenants.id })
            .from(tenants)
            .innerJoin(rooms, eq(tenants.roomId, rooms.id))
            .where(and(
              eq(rooms.propertyId, property.id),
              inArray(tenants.id, tenantIdCandidates.filter(isUuid))
            ))
        : [];
      const tenantMap = await mapRecordIds(
        tenantInput,
        new Set(currentTenants.map((row) => row.id)),
        property.id,
        "tenants"
      );
      addExistingIds(tenantMap, currentTenants.map((row) => row.id));
      idMaps.tenants = submittedIdMappings(tenantMap, tenantInput);

      const tenantValues = tenantInput.map((row) => ({
        id: relationId(tenantMap, row.id, "tenant.id"),
        roomId: relationId(roomMap, row.roomId, "tenant.roomId"),
        nama: requiredText(row, "nama", 150),
        noWa: requiredText(row, "noWa", 40),
        tglMasuk: dateValue(row, "tglMasuk")!,
        hariJatuhTempo: dayOfMonth(row),
        durasiSewaDefault: leaseDurationValue(row.durasiSewaDefault),
        tglKeluar: dateValue(row, "tglKeluar", true),
        catatan: optionalText(row, "catatan", 2000),
      }));
      if (tenantValues.length) {
        await tx.insert(tenants).values(tenantValues).onConflictDoNothing();
      }

      const tenantIds = Array.from(new Set([
        ...tenantInput.map((row) => relationId(tenantMap, row.id, "tenant.id")),
        ...invoiceInput.map((row) => relationId(tenantMap, row.tenantId, "invoice.tenantId")),
        ...managedInput.map((row) => relationId(tenantMap, row.tenantId, "managedInvoice.tenantId")),
      ]));
      const invoicePeriods = Array.from(new Set(
        invoiceInput.map((row) => requiredText(row, "periode", 20))
      ));
      const currentInvoices = tenantIds.length && invoicePeriods.length
        ? await tx
            .select()
            .from(invoices)
            .where(and(
              inArray(invoices.tenantId, tenantIds),
              inArray(invoices.periode, invoicePeriods)
            ))
        : [];
      const invoiceMap = await mapRecordIds(
        invoiceInput,
        new Set(currentInvoices.map((row) => row.id)),
        property.id,
        "invoices"
      );
      for (const row of invoiceInput) {
        const tenantId = relationId(tenantMap, row.tenantId, "invoice.tenantId");
        const existingInvoice = currentInvoices.find(
          (invoice) => invoice.tenantId === tenantId && invoice.periode === row.periode
        );
        if (existingInvoice) {
          invoiceMap.set(requiredText(row, "id", 200), existingInvoice.id);
        }
      }
      addExistingIds(invoiceMap, currentInvoices.map((row) => row.id));
      idMaps.invoices = submittedIdMappings(invoiceMap, invoiceInput);

      const invoiceValues = invoiceInput.map((row) => ({
        id: relationId(invoiceMap, row.id, "invoice.id"),
        tenantId: relationId(tenantMap, row.tenantId, "invoice.tenantId"),
        roomId: relationId(roomMap, row.roomId, "invoice.roomId"),
        periode: requiredText(row, "periode", 20),
        nominalSewa: String(numericValue(row, "nominalSewa")!),
        denda: String(numericValue(row, "denda")!),
        dendaDisesuaikanManual: row.dendaDisesuaikanManual === true,
        jatuhTempo: dateValue(row, "jatuhTempo")!,
        status: requiredText(row, "status", 30),
        catatanPenyesuaian: optionalText(row, "catatanPenyesuaian", 2000),
      }));
      if (invoiceValues.length) {
        await tx.insert(invoices).values(invoiceValues).onConflictDoNothing();
      }

      const invoiceIds = Array.from(new Set(invoiceValues.map((row) => row.id)));
      const currentPayments = invoiceIds.length
        ? await tx.select().from(payments).where(inArray(payments.invoiceId, invoiceIds))
        : [];
      const paymentInput = invoiceInput.flatMap((invoice) => {
        const payment = invoice.payment;
        if (!payment || typeof payment !== "object" || Array.isArray(payment)) return [];
        return [payment as Record<string, unknown>];
      });
      const paymentMap = await mapRecordIds(
        paymentInput,
        new Set(currentPayments.map((row) => row.id)),
        property.id,
        "payments"
      );
      addExistingIds(paymentMap, currentPayments.map((row) => row.id));
      idMaps.payments = submittedIdMappings(paymentMap, paymentInput);

      const paymentValues = invoiceInput.flatMap((invoice) => {
        const payment = invoice.payment;
        if (!payment || typeof payment !== "object" || Array.isArray(payment)) return [];
        const paymentRow = payment as Record<string, unknown>;
        return [{
          id: relationId(paymentMap, paymentRow.id, "payment.id"),
          invoiceId: relationId(invoiceMap, invoice.id, "payment.invoiceId"),
          tanggalBayar: dateValue(paymentRow, "tanggalBayar")!,
          nominal: String(numericValue(paymentRow, "nominal")!),
          metode: requiredText(paymentRow, "metode", 30),
          buktiUrl: optionalText(paymentRow, "buktiUrl", 3_000_000),
          buktiNama: optionalText(paymentRow, "buktiNama", 255),
        }];
      });
      if (paymentValues.length) {
        await tx.insert(payments).values(paymentValues).onConflictDoNothing();
        for (const invoice of invoiceInput) {
          if (!invoice.payment) continue;
          await tx
            .update(invoices)
            .set({ status: "lunas" })
            .where(eq(invoices.id, relationId(invoiceMap, invoice.id, "invoice.id")));
        }
      }

      const managedIds = managedInput.map((row) => requiredText(row, "id", 200));
      const uuidManagedIds = managedIds.filter(isUuid);
      const currentManaged = tenantIds.length && uuidManagedIds.length
        ? await tx
            .select({ id: managedInvoices.id })
            .from(managedInvoices)
            .innerJoin(rooms, eq(managedInvoices.roomId, rooms.id))
            .where(and(
              eq(rooms.propertyId, property.id),
              inArray(managedInvoices.tenantId, tenantIds),
              inArray(managedInvoices.id, uuidManagedIds)
            ))
        : [];
      const managedMap = await mapRecordIds(
        managedInput,
        new Set(currentManaged.map((row) => row.id)),
        property.id,
        "managed_invoices"
      );
      addExistingIds(managedMap, currentManaged.map((row) => row.id));
      idMaps.managedInvoices = submittedIdMappings(managedMap, managedInput);
      const managedValues = managedInput.map((row) => {
        const receipt = row.receipt && typeof row.receipt === "object" && !Array.isArray(row.receipt)
          ? row.receipt as Record<string, unknown>
          : null;
        const period = requiredText(row, "periode", 7);
        const dueDate = dateValue(row, "jatuhTempo")!;
        const cycle = requiredText(row, "siklusSewa", 30);
        if (!isDueDateWithinCycle(period, dueDate, cycle)) {
          throw new RequestError("Tanggal jatuh tempo harus berada dalam rentang siklus tagihan.", 400);
        }
        return {
          id: relationId(managedMap, row.id, "managedInvoice.id"),
          invoiceNumber: requiredText(row, "invoiceNumber", 100),
          tenantId: relationId(tenantMap, row.tenantId, "managedInvoice.tenantId"),
          roomId: relationId(roomMap, row.roomId, "managedInvoice.roomId"),
          periode: period,
          siklusSewa: cycle,
          hargaSewaDasar: String(numericValue(row, "hargaSewaDasar")!),
          biayaTambahanLabel: optionalText(row, "biayaTambahanLabel", 255),
          biayaTambahan: String(numericValue(row, "biayaTambahan", true) ?? 0),
          diskon: String(numericValue(row, "diskon", true) ?? 0),
          totalTagihan: String(numericValue(row, "totalTagihan")!),
          jatuhTempo: dueDate,
          status: requiredText(row, "status", 30),
          receiptNumber: receipt ? requiredText(receipt, "receiptNumber", 100) : null,
          receiptTanggalBayar: receipt ? dateValue(receipt, "tanggalBayar") : null,
          receiptMetode: receipt ? requiredText(receipt, "metode", 30) : null,
          receiptNominal: receipt ? String(numericValue(receipt, "nominalDibayar")!) : null,
        };
      });
      if (managedValues.length) {
        await tx.insert(managedInvoices).values(managedValues).onConflictDoNothing();
        for (const row of managedValues) {
          if (!row.receiptNumber) continue;
          await tx
            .update(managedInvoices)
            .set({
              status: "LUNAS",
              receiptNumber: row.receiptNumber,
              receiptTanggalBayar: row.receiptTanggalBayar,
              receiptMetode: row.receiptMetode,
              receiptNominal: row.receiptNominal,
            })
            .where(eq(managedInvoices.id, row.id));
        }
      }

      const maintenanceIds = maintenanceInput.map((row) => requiredText(row, "id", 200));
      const uuidMaintenanceIds = maintenanceIds.filter(isUuid);
      const currentMaintenance = uuidMaintenanceIds.length
        ? await tx
            .select({ id: maintenanceNotes.id })
            .from(maintenanceNotes)
            .where(and(
              eq(maintenanceNotes.propertyId, property.id),
              inArray(maintenanceNotes.id, uuidMaintenanceIds)
            ))
        : [];
      const maintenanceMap = await mapRecordIds(
        maintenanceInput,
        new Set(currentMaintenance.map((row) => row.id)),
        property.id,
        "maintenance_notes"
      );
      addExistingIds(maintenanceMap, currentMaintenance.map((row) => row.id));
      idMaps.maintenanceNotes = submittedIdMappings(maintenanceMap, maintenanceInput);
      const maintenanceValues = maintenanceInput.map((row) => ({
        id: relationId(maintenanceMap, row.id, "maintenanceNote.id"),
        propertyId: property.id,
        roomId: row.roomId === null || row.roomId === undefined
          ? null
          : relationId(roomMap, row.roomId, "maintenanceNote.roomId"),
        lokasiLabel: requiredText(row, "lokasiLabel", 150),
        judul: requiredText(row, "judul", 255),
        deskripsi: requiredText(row, "deskripsi", 5000),
        tanggalDilaporkan: dateValue(row, "tanggalDilaporkan")!,
        status: requiredText(row, "status", 30),
        biaya: numericValue(row, "biaya", true) === null
          ? null
          : String(numericValue(row, "biaya", true)),
        fotoUrl: optionalText(row, "fotoUrl", 3_000_000),
        fotoNama: optionalText(row, "fotoNama", 255),
      }));
      if (maintenanceValues.length) {
        await tx.insert(maintenanceNotes).values(maintenanceValues).onConflictDoNothing();
      }

      if (submittedOnboarding) {
        const currentOnboarding = property.onboarding as OnboardingChecklist;
        responseOnboarding = {
          isiNamaKos: currentOnboarding.isiNamaKos || submittedOnboarding.isiNamaKos,
          tambahKamar: currentOnboarding.tambahKamar || submittedOnboarding.tambahKamar,
          tambahPenghuni: currentOnboarding.tambahPenghuni || submittedOnboarding.tambahPenghuni,
          lihatTagihanPertama: currentOnboarding.lihatTagihanPertama || submittedOnboarding.lihatTagihanPertama,
          dismissed: currentOnboarding.dismissed || submittedOnboarding.dismissed,
        };
        await tx
          .update(properties)
          .set({ onboarding: responseOnboarding })
          .where(eq(properties.id, property.id));
      }

      const paymentByInvoice = new Map(
        paymentValues.map((payment) => [payment.invoiceId, payment])
      );
      responseRecords = {
        rooms: roomValues.map((room) => ({
          id: room.id,
          nomor: room.nomor,
          harga: Number(room.harga),
          status: room.status as RoomRecord["status"],
          catatan: room.catatan ?? undefined,
        })),
        tenants: tenantValues.map((tenant) => ({
          id: tenant.id,
          roomId: tenant.roomId,
          nama: tenant.nama,
          noWa: tenant.noWa,
          tglMasuk: tenant.tglMasuk,
          hariJatuhTempo: tenant.hariJatuhTempo,
          durasiSewaDefault: tenant.durasiSewaDefault,
          tglKeluar: tenant.tglKeluar,
          catatan: tenant.catatan ?? undefined,
        })),
        invoices: invoiceValues.map((invoice) => {
          const payment = paymentByInvoice.get(invoice.id);
          return {
            id: invoice.id,
            tenantId: invoice.tenantId,
            roomId: invoice.roomId,
            periode: invoice.periode,
            nominalSewa: Number(invoice.nominalSewa),
            denda: Number(invoice.denda),
            dendaDisesuaikanManual: invoice.dendaDisesuaikanManual,
            jatuhTempo: invoice.jatuhTempo,
            status: payment ? "lunas" : invoice.status as InvoiceRecord["status"],
            catatanPenyesuaian: invoice.catatanPenyesuaian ?? undefined,
            payment: payment
              ? {
                  id: payment.id,
                  invoiceId: payment.invoiceId,
                  tanggalBayar: payment.tanggalBayar,
                  nominal: Number(payment.nominal),
                  metode: payment.metode as PaymentRecord["metode"],
                  buktiUrl: payment.buktiUrl,
                  buktiNama: payment.buktiNama,
                }
              : null,
          };
        }),
        managedInvoices: managedValues.map((invoice) => ({
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          tenantId: invoice.tenantId,
          roomId: invoice.roomId,
          periode: invoice.periode,
          siklusSewa: invoice.siklusSewa as ManagedInvoice["siklusSewa"],
          hargaSewaDasar: Number(invoice.hargaSewaDasar),
          biayaTambahanLabel: invoice.biayaTambahanLabel ?? undefined,
          biayaTambahan: Number(invoice.biayaTambahan),
          diskon: Number(invoice.diskon),
          denda: Math.max(
            0,
            Number(invoice.totalTagihan) -
              Number(invoice.hargaSewaDasar) -
              Number(invoice.biayaTambahan) +
              Number(invoice.diskon)
          ),
          totalTagihan: Number(invoice.totalTagihan),
          jatuhTempo: invoice.jatuhTempo,
          status: invoice.receiptNumber
            ? "LUNAS"
            : invoice.status as ManagedInvoice["status"],
          receipt: invoice.receiptNumber
            ? {
                receiptNumber: invoice.receiptNumber,
                tanggalBayar: invoice.receiptTanggalBayar ?? "",
                metode: (invoice.receiptMetode || "Tunai") as NonNullable<ManagedInvoice["receipt"]>["metode"],
                nominalDibayar: Number(invoice.receiptNominal ?? invoice.totalTagihan),
              }
            : null,
        })),
        payments: paymentValues.map((payment) => ({
          id: payment.id,
          invoiceId: payment.invoiceId,
          tanggalBayar: payment.tanggalBayar,
          nominal: Number(payment.nominal),
          metode: payment.metode as PaymentRecord["metode"],
          buktiUrl: payment.buktiUrl,
          buktiNama: payment.buktiNama,
        })),
        maintenanceNotes: maintenanceValues.map((note) => ({
          id: note.id,
          roomId: note.roomId,
          lokasiLabel: note.lokasiLabel,
          judul: note.judul,
          deskripsi: note.deskripsi,
          tanggalDilaporkan: note.tanggalDilaporkan,
          status: note.status as MaintenanceNote["status"],
          biaya: note.biaya === null ? null : Number(note.biaya),
          fotoUrl: note.fotoUrl,
          fotoNama: note.fotoNama,
        })),
      };
    });

    timings.mutation = performance.now() - mutationStartedAt;
    if (includeSnapshot) {
      responseRecords = await readSnapshot(database, property.id, timings);
    }
    return jsonWithTimings({
      success: true,
      data: {
        ...responseRecords,
        onboarding: responseOnboarding,
      },
      idMaps,
    }, timings);
  } catch (error) {
    return respondError(error, "POST", timings);
  }
}

export async function PATCH(request: Request) {
  const timings: RequestTimings = { startedAt: performance.now() };
  try {
    const ip = await getClientIp(request);
    const rateLimit = checkRateLimit(`data-patch-${ip}`, { windowMs: 60000, maxRequests: 30 });
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Terlalu banyak permintaan." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      throw new RequestError("Isi permintaan bukan JSON yang valid.", 400);
    }
    const uuidFields = [
      "deleteTenantId",
      "deleteRoomId",
      "deleteManagedInvoiceId",
      "managedInvoiceId",
      "deleteMaintenanceNoteId",
      "maintenanceNoteId",
      "tenantId",
      "roomId",
    ];
    for (const field of uuidFields) {
      if (body[field] !== undefined) requiredUuid(body[field], field);
    }

    const database = getDb();
    const property = await getOwnerProperty(database, timings);
    const mutationStartedAt = performance.now();
    const changedRecords = emptySnapshot();
    const deleted: DataDelta["deleted"] = {};

    if (body.property && typeof body.property === "object" && !Array.isArray(body.property)) {
      const propertyInput = body.property as Record<string, unknown>;
      const update: Partial<typeof properties.$inferInsert> = {};
      if (propertyInput.namaKos !== undefined) update.namaKos = requiredText(propertyInput, "namaKos", 100);
      if (propertyInput.alamat !== undefined) {
        if (typeof propertyInput.alamat !== "string" || propertyInput.alamat.length > 500) {
          throw new RequestError("Alamat tidak valid.", 400);
        }
        update.alamat = propertyInput.alamat.trim();
      }
      if (propertyInput.tanggalJatuhTempoDefault !== undefined) {
        const dueDay = numericValue(propertyInput, "tanggalJatuhTempoDefault");
        if (!Number.isInteger(dueDay) || dueDay! < 1 || dueDay! > 31) {
          throw new RequestError("Tanggal jatuh tempo default harus 1 sampai 31.", 400);
        }
        update.tanggalJatuhTempoDefault = dueDay!;
      }
      if (propertyInput.modeJatuhTempo !== undefined) {
        if (propertyInput.modeJatuhTempo !== "serentak" && propertyInput.modeJatuhTempo !== "tanggal_masuk") {
          throw new RequestError("Mode jatuh tempo tidak valid.", 400);
        }
        update.modeJatuhTempo = propertyInput.modeJatuhTempo;
      }
      if (propertyInput.theme !== undefined) {
        if (propertyInput.theme !== "light" && propertyInput.theme !== "dark") {
          throw new RequestError("Tema tampilan tidak valid.", 400);
        }
        update.theme = propertyInput.theme;
      }
      if (propertyInput.aturanDenda !== undefined) {
        const rule = propertyInput.aturanDenda;
        if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
          throw new RequestError("Aturan denda tidak valid.", 400);
        }
        const record = rule as Record<string, unknown>;
        if (typeof record.aktif !== "boolean" ||
            (record.jenis !== "nominal_per_hari" && record.jenis !== "persentase_sekali")) {
          throw new RequestError("Aturan denda tidak valid.", 400);
        }
        const nilai = numericValue(record, "nilai");
        const mulaiSetelahHari = numericValue(record, "mulaiSetelahHari");
        if (!Number.isInteger(mulaiSetelahHari) || (record.jenis === "persentase_sekali" && nilai! > 100)) {
          throw new RequestError("Nilai aturan denda tidak valid.", 400);
        }
        update.aturanDenda = {
          aktif: record.aktif,
          jenis: record.jenis,
          nilai: nilai!,
          mulaiSetelahHari: mulaiSetelahHari!,
        };
      }
      if (propertyInput.templateWa !== undefined) {
        if (typeof propertyInput.templateWa !== "string" || propertyInput.templateWa.length > 5000) {
          throw new RequestError("Template WhatsApp tidak valid.", 400);
        }
        update.templateWa = propertyInput.templateWa;
      }
      if (propertyInput.infoRekening !== undefined) {
        const info = propertyInput.infoRekening;
        if (!info || typeof info !== "object" || Array.isArray(info)) {
          throw new RequestError("Info rekening tidak valid.", 400);
        }
        const record = info as Record<string, unknown>;
        update.infoRekening = {
          namaBank: typeof record.namaBank === "string" ? record.namaBank.slice(0, 100) : "",
          nomorRekening: typeof record.nomorRekening === "string" ? record.nomorRekening.slice(0, 100) : "",
          atasNama: typeof record.atasNama === "string" ? record.atasNama.slice(0, 100) : "",
        };
      }
      if (!Object.keys(update).length) throw new RequestError("Tidak ada pengaturan yang diperbarui.", 400);
      await database.update(properties).set(update).where(eq(properties.id, property.id));
      if (typeof propertyInput.namaKos === "string" && propertyInput.namaKos.trim()) {
        const onboarding = property.onboarding as OnboardingChecklist;
        if (!onboarding.isiNamaKos) {
          await database.update(properties)
            .set({ onboarding: { ...onboarding, isiNamaKos: true } })
            .where(eq(properties.id, property.id));
        }
      }
    } else if (body.onboarding !== undefined) {
      const submitted = onboardingValue(body.onboarding);
      const current = property.onboarding as OnboardingChecklist;
      const onboarding = {
        isiNamaKos: current.isiNamaKos || submitted.isiNamaKos,
        tambahKamar: current.tambahKamar || submitted.tambahKamar,
        tambahPenghuni: current.tambahPenghuni || submitted.tambahPenghuni,
        lihatTagihanPertama: current.lihatTagihanPertama || submitted.lihatTagihanPertama,
        dismissed: current.dismissed || submitted.dismissed,
      };
      await database
        .update(properties)
        .set({ onboarding })
        .where(eq(properties.id, property.id));
    } else if (typeof body.deleteTenantId === "string") {
      const [tenant] = await database
        .select({ id: tenants.id })
        .from(tenants)
        .innerJoin(rooms, eq(tenants.roomId, rooms.id))
        .where(and(
          eq(tenants.id, body.deleteTenantId),
          eq(rooms.propertyId, property.id)
        ))
        .limit(1);
      if (!tenant) throw new RequestError("Data penghuni tidak ditemukan.", 404);
      const [invoice] = await database
        .select({ id: invoices.id })
        .from(invoices)
        .where(eq(invoices.tenantId, tenant.id))
        .limit(1);
      const [managedInvoice] = await database
        .select({ id: managedInvoices.id })
        .from(managedInvoices)
        .where(eq(managedInvoices.tenantId, tenant.id))
        .limit(1);
      if (invoice || managedInvoice) {
        throw new RequestError("Penghuni memiliki riwayat tagihan. Tandai sebagai keluar agar rekap tetap utuh.", 409);
      }
      await database.delete(tenants).where(eq(tenants.id, tenant.id));
      deleted.tenants = [tenant.id];
    } else if (typeof body.deleteRoomId === "string") {
      const [room] = await database
        .select({ id: rooms.id })
        .from(rooms)
        .where(and(eq(rooms.id, body.deleteRoomId), eq(rooms.propertyId, property.id)))
        .limit(1);
      if (!room) throw new RequestError("Data kamar tidak ditemukan.", 404);
      const [tenant] = await database.select({ id: tenants.id }).from(tenants).where(eq(tenants.roomId, room.id)).limit(1);
      const [invoice] = await database.select({ id: invoices.id }).from(invoices).where(eq(invoices.roomId, room.id)).limit(1);
      const [managedInvoice] = await database.select({ id: managedInvoices.id }).from(managedInvoices).where(eq(managedInvoices.roomId, room.id)).limit(1);
      const [maintenanceNote] = await database.select({ id: maintenanceNotes.id }).from(maintenanceNotes).where(eq(maintenanceNotes.roomId, room.id)).limit(1);
      if (tenant || invoice || managedInvoice || maintenanceNote) {
        throw new RequestError("Kamar memiliki relasi atau riwayat. Hapus hanya kamar yang belum pernah digunakan.", 409);
      }
      await database.delete(rooms).where(eq(rooms.id, room.id));
      deleted.rooms = [room.id];
    } else if (typeof body.deleteManagedInvoiceId === "string") {
      const [invoice] = await database
        .select({ id: managedInvoices.id, status: managedInvoices.status, receiptNumber: managedInvoices.receiptNumber })
        .from(managedInvoices)
        .innerJoin(rooms, eq(managedInvoices.roomId, rooms.id))
        .where(and(
          eq(managedInvoices.id, body.deleteManagedInvoiceId),
          eq(rooms.propertyId, property.id)
        ))
        .limit(1);
      if (!invoice) throw new RequestError("Tagihan tidak ditemukan.", 404);
      if (invoice.receiptNumber || invoice.status === "LUNAS") {
        throw new RequestError("Tagihan lunas tidak dapat dihapus agar jejak pembayaran dan rekap tetap utuh.", 409);
      }
      await database.delete(managedInvoices).where(eq(managedInvoices.id, invoice.id));
      deleted.managedInvoices = [invoice.id];
    } else if (typeof body.managedInvoiceId === "string") {
      const [invoice] = await database
        .select({ managedInvoice: managedInvoices, roomPrice: rooms.harga })
        .from(managedInvoices)
        .innerJoin(rooms, eq(managedInvoices.roomId, rooms.id))
        .where(and(
          eq(managedInvoices.id, body.managedInvoiceId),
          eq(rooms.propertyId, property.id)
        ))
        .limit(1);
      if (!invoice) throw new RequestError("Tagihan tidak ditemukan.", 404);
      const current = invoice.managedInvoice;
      if (current.receiptNumber || current.status === "LUNAS") {
        throw new RequestError("Tagihan lunas tidak dapat diubah.", 409);
      }
      const input = body.managedInvoice && typeof body.managedInvoice === "object" && !Array.isArray(body.managedInvoice)
        ? body.managedInvoice as Record<string, unknown>
        : {};
      const cycles = ["bulanan", "3_bulanan", "6_bulanan", "tahunan"] as const;
      const multiplierByCycle = { bulanan: 1, "3_bulanan": 3, "6_bulanan": 6, tahunan: 12 };
      let cycle = current.siklusSewa as keyof typeof multiplierByCycle;
      if (input.siklusSewa !== undefined) {
        if (typeof input.siklusSewa !== "string" || !cycles.includes(input.siklusSewa as typeof cycles[number])) {
          throw new RequestError("Siklus sewa tidak valid.", 400);
        }
        cycle = input.siklusSewa as keyof typeof multiplierByCycle;
      }
      let period = current.periode;
      if (input.periode !== undefined) {
        period = requiredText(input, "periode", 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new RequestError("Periode tidak valid.", 400);
        if (period !== current.periode) {
          const [duplicate] = await database
            .select({ id: managedInvoices.id })
            .from(managedInvoices)
            .where(and(
              eq(managedInvoices.tenantId, current.tenantId),
              eq(managedInvoices.periode, period),
              ne(managedInvoices.id, current.id)
            ))
            .limit(1);
          if (duplicate) {
            throw new RequestError("Penghuni sudah memiliki tagihan pada periode tersebut.", 409);
          }
        }
      }
      const extra = input.biayaTambahan === undefined
        ? Number(current.biayaTambahan)
        : numericValue(input, "biayaTambahan")!;
      const discount = input.diskon === undefined
        ? Number(current.diskon)
        : numericValue(input, "diskon")!;
      const dueDate = input.jatuhTempo === undefined
        ? String(current.jatuhTempo).slice(0, 10)
        : dateValue(input, "jatuhTempo")!;
      if (!isDueDateWithinCycle(period, dueDate, cycle)) {
        throw new RequestError("Tanggal jatuh tempo harus berada dalam rentang siklus tagihan.", 400);
      }
      const base = Number(invoice.roomPrice) * multiplierByCycle[cycle];
      const existingFine = Math.max(
        0,
        Number(current.totalTagihan) -
          Number(current.hargaSewaDasar) -
          Number(current.biayaTambahan) +
          Number(current.diskon)
      );
      const total = Math.max(0, base + extra - discount + existingFine);
      const [updated] = await database
        .update(managedInvoices)
        .set({
          periode: period,
          siklusSewa: cycle,
          hargaSewaDasar: String(base),
          biayaTambahan: String(extra),
          biayaTambahanLabel: input.biayaTambahanLabel === undefined
            ? current.biayaTambahanLabel
            : optionalText(input, "biayaTambahanLabel", 255),
          diskon: String(discount),
          totalTagihan: String(total),
          jatuhTempo: dueDate,
        })
        .where(eq(managedInvoices.id, current.id))
        .returning();
      if (updated) changedRecords.managedInvoices = [managedInvoiceRecord(updated)];
    } else if (typeof body.deleteMaintenanceNoteId === "string") {
      const [note] = await database
        .select({ id: maintenanceNotes.id })
        .from(maintenanceNotes)
        .where(and(
          eq(maintenanceNotes.id, body.deleteMaintenanceNoteId),
          eq(maintenanceNotes.propertyId, property.id)
        ))
        .limit(1);
      if (!note) throw new RequestError("Catatan perawatan tidak ditemukan.", 404);
      await database
        .delete(maintenanceNotes)
        .where(eq(maintenanceNotes.id, note.id));
      deleted.maintenanceNotes = [note.id];
    } else if (typeof body.maintenanceNoteId === "string") {
      const noteInput = body.maintenanceNote && typeof body.maintenanceNote === "object" && !Array.isArray(body.maintenanceNote)
        ? body.maintenanceNote as Record<string, unknown>
        : body;
      const [note] = await database
        .select()
        .from(maintenanceNotes)
        .where(and(
          eq(maintenanceNotes.id, body.maintenanceNoteId),
          eq(maintenanceNotes.propertyId, property.id)
        ))
        .limit(1);
      if (!note) throw new RequestError("Catatan perawatan tidak ditemukan.", 404);
      const update: Partial<typeof maintenanceNotes.$inferInsert> = {};
      if (noteInput.roomId !== undefined) {
        if (noteInput.roomId === null) {
          update.roomId = null;
        } else {
          const roomId = requiredUuid(noteInput.roomId, "roomId");
          const [room] = await database
            .select({ id: rooms.id, nomor: rooms.nomor })
            .from(rooms)
            .where(and(eq(rooms.id, roomId), eq(rooms.propertyId, property.id)))
            .limit(1);
          if (!room) throw new RequestError("Kamar perawatan tidak ditemukan.", 404);
          update.roomId = room.id;
          update.lokasiLabel = `Kamar ${room.nomor}`;
        }
      }
      if (noteInput.lokasiLabel !== undefined) {
        update.lokasiLabel = requiredText(noteInput, "lokasiLabel", 150);
      }
      if (noteInput.judul !== undefined) update.judul = requiredText(noteInput, "judul", 255);
      if (noteInput.deskripsi !== undefined) update.deskripsi = requiredText(noteInput, "deskripsi", 5000);
      if (noteInput.tanggalDilaporkan !== undefined) {
        update.tanggalDilaporkan = dateValue(noteInput, "tanggalDilaporkan")!;
      }
      if (noteInput.status !== undefined) {
        const status = requiredText(noteInput, "status", 30);
        if (!["dilaporkan", "diproses", "selesai"].includes(status)) {
          throw new RequestError("Status perawatan tidak valid.", 400);
        }
        update.status = status;
      }
      if (noteInput.biaya !== undefined) {
        const biaya = numericValue(noteInput, "biaya", true);
        update.biaya = biaya === null ? null : String(biaya);
      }
      if (noteInput.fotoUrl !== undefined) {
        update.fotoUrl = optionalText(noteInput, "fotoUrl", 3_000_000);
      }
      if (noteInput.fotoNama !== undefined) {
        update.fotoNama = optionalText(noteInput, "fotoNama", 255);
      }
      const [updated] = await database
        .update(maintenanceNotes)
        .set(update)
        .where(eq(maintenanceNotes.id, note.id))
        .returning();
      if (updated) changedRecords.maintenanceNotes = [maintenanceRecord(updated)];
    } else if (typeof body.tenantId === "string") {
      const tenantInput = body.tenant && typeof body.tenant === "object" && !Array.isArray(body.tenant)
        ? body.tenant as Record<string, unknown>
        : {};
      const [tenant] = await database
        .select({ id: tenants.id, roomId: tenants.roomId, tglMasuk: tenants.tglMasuk })
        .from(tenants)
        .innerJoin(rooms, eq(tenants.roomId, rooms.id))
        .where(and(
          eq(tenants.id, body.tenantId),
          eq(rooms.propertyId, property.id)
        ))
        .limit(1);
      if (!tenant) throw new RequestError("Data penghuni tidak ditemukan.", 404);
      const update: Partial<typeof tenants.$inferInsert> = {};
      if (tenantInput.roomId !== undefined) {
        const roomId = requiredUuid(tenantInput.roomId, "roomId");
        const [room] = await database
          .select({ id: rooms.id })
          .from(rooms)
          .where(and(eq(rooms.id, roomId), eq(rooms.propertyId, property.id)))
          .limit(1);
        if (!room) throw new RequestError("Kamar penghuni tidak ditemukan.", 404);
        update.roomId = room.id;
      }
      if (tenantInput.nama !== undefined) update.nama = requiredText(tenantInput, "nama", 150);
      if (tenantInput.noWa !== undefined) update.noWa = requiredText(tenantInput, "noWa", 40);
      if (tenantInput.tglMasuk !== undefined) {
        const moveInDate = dateValue(tenantInput, "tglMasuk")!;
        update.tglMasuk = moveInDate;
        if (moveInDate !== String(tenant.tglMasuk).slice(0, 10)) {
          update.hariJatuhTempo = Number(moveInDate.slice(-2));
        }
      }
      if (tenantInput.durasiSewaDefault !== undefined) {
        update.durasiSewaDefault = leaseDurationValue(tenantInput.durasiSewaDefault);
      }
      if (tenantInput.tglKeluar !== undefined) update.tglKeluar = dateValue(tenantInput, "tglKeluar", true);
      if (tenantInput.catatan !== undefined) update.catatan = optionalText(tenantInput, "catatan", 2000);
      const [updated] = await database
        .update(tenants)
        .set(update)
        .where(eq(tenants.id, tenant.id))
        .returning();
      if (updated) changedRecords.tenants = [tenantRecord(updated)];
    } else if (typeof body.roomId === "string") {
      const roomInput = body.room && typeof body.room === "object" && !Array.isArray(body.room)
        ? body.room as Record<string, unknown>
        : {};
      const [room] = await database
        .select({ id: rooms.id })
        .from(rooms)
        .where(and(eq(rooms.id, body.roomId), eq(rooms.propertyId, property.id)))
        .limit(1);
      if (!room) throw new RequestError("Data kamar tidak ditemukan.", 404);
      const update: Partial<typeof rooms.$inferInsert> = {};
      if (roomInput.nomor !== undefined) update.nomor = requiredText(roomInput, "nomor", 100);
      if (roomInput.harga !== undefined) update.harga = String(numericValue(roomInput, "harga")!);
      if (roomInput.status !== undefined) {
        const status = requiredText(roomInput, "status", 30);
        if (!["terisi", "kosong", "perawatan"].includes(status)) {
          throw new RequestError("Status kamar tidak valid.", 400);
        }
        update.status = status;
      }
      if (roomInput.catatan !== undefined) update.catatan = optionalText(roomInput, "catatan", 2000);
      if (Object.keys(update).length) {
        const [updated] = await database
          .update(rooms)
          .set(update)
          .where(eq(rooms.id, room.id))
          .returning();
        if (updated) changedRecords.rooms = [roomRecord(updated)];
      }
    } else {
      throw new RequestError("Operasi pembaruan tidak valid.", 400);
    }

    const needsUpdatedProperty =
      (body.property && typeof body.property === "object" && !Array.isArray(body.property)) ||
      body.onboarding !== undefined;
    const [updatedProperty] = needsUpdatedProperty
      ? await database
          .select()
          .from(properties)
          .where(eq(properties.id, property.id))
          .limit(1)
      : [property];
    timings.mutation = performance.now() - mutationStartedAt;
    return jsonWithTimings({
      success: true,
      data: {
        ...changedRecords,
        onboarding: updatedProperty.onboarding as OnboardingChecklist,
        property: {
          namaKos: updatedProperty.namaKos,
          alamat: updatedProperty.alamat,
          tanggalJatuhTempoDefault: updatedProperty.tanggalJatuhTempoDefault,
          modeJatuhTempo: updatedProperty.modeJatuhTempo,
          theme: updatedProperty.theme,
          infoRekening: updatedProperty.infoRekening,
          aturanDenda: updatedProperty.aturanDenda,
          templateWa: updatedProperty.templateWa,
        },
      },
      deleted,
    }, timings);
  } catch (error) {
    return respondError(error, "PATCH", timings);
  }
}
