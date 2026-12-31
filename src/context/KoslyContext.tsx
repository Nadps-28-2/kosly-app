"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  INITIAL_ACCOUNT,
  INITIAL_ADMIN_ACCOUNTS,
  INITIAL_INVOICES,
  INITIAL_MAINTENANCE_NOTES,
  INITIAL_MANAGED_INVOICES,
  INITIAL_ONBOARDING,
  INITIAL_PROPERTY,
  INITIAL_ROOMS,
  INITIAL_SUBSCRIPTION_PAYMENTS,
  INITIAL_TENANTS,
} from "@/data/mockKosly";
import {
  BILLING_CYCLE_MULTIPLIER,
  diffCalendarDays,
  formatRupiah,
  getWIBToday,
  REFERENCE_TODAY_WIB,
} from "@/lib/format";
import {
  AdminAccountEntry,
  BillingCycle,
  BillingInvoiceStatus,
  BillingPaymentMethod,
  InvoiceRecord,
  InvoiceStatus,
  InvoiceView,
  KosAccount,
  KosProperty,
  LeaseDurationMonths,
  LateFineRule,
  MaintenanceNote,
  MaintenanceStatus,
  ManagedInvoice,
  ManagedInvoiceView,
  OnboardingChecklist,
  PaymentMethod,
  PlanStatus,
  RoomRecord,
  RoomStatus,
  SubscriptionPaymentRecord,
  TenantRecord,
} from "@/types/kosly";
import { useSession, signOut as betterAuthSignOut } from "@/lib/auth-client";
import { fetchSessionRole } from "@/lib/session-role";
import {
  isVercelCheckpointResponse,
  VERCEL_CHECKPOINT_MESSAGE,
} from "@/lib/vercel-checkpoint";
import { deriveRoomStatuses } from "@/lib/room-status";
import {
  addMonthsClampedToDate,
  billingCycleFromDuration,
  dueDateForCycle,
  dueDateForPeriod,
  getMoveInDueDay,
  getTenantDueDay,
  isDueDateWithinCycle,
} from "@/lib/due-date";

export type ThemeMode = "light" | "dark";

export interface ToastMessage {
  id: number;
  title: string;
  detail?: string;
  tone?: "success" | "info" | "warning";
}

function recordClientMeasure(name: string, startTime: number) {
  if (typeof performance === "undefined") return;
  try {
    performance.measure(`kosly:${name}`, {
      start: startTime,
      end: performance.now(),
    });
  } catch {
    // Performance entries are diagnostic only.
  }
}

interface MarkPaidPayload {
  tanggalBayar: string;
  metode: PaymentMethod;
  buktiUrl?: string | null;
  buktiNama?: string | null;
}

interface InvoiceAdjustmentPayload {
  nominalSewa: number;
  denda: number;
  catatanPenyesuaian?: string;
}

interface RoomPayload {
  nomor: string;
  harga: number;
  status: RoomStatus;
  catatan?: string;
}

interface TenantPayload {
  roomId: string;
  nama: string;
  noWa: string;
  tglMasuk: string;
  hariJatuhTempo: number;
  durasiSewaDefault: LeaseDurationMonths;
  catatan?: string;
  buatTagihanAwal?: boolean;
}

interface MaintenancePayload {
  roomId: string | null;
  judul: string;
  deskripsi: string;
  tanggalDilaporkan: string;
  status: MaintenanceStatus;
  biaya?: number | null;
  fotoUrl?: string | null;
  fotoNama?: string | null;
}

interface ManagedInvoicePayload {
  tenantId: string;
  periode: string;
  siklusSewa: BillingCycle;
  biayaTambahanLabel?: string;
  biayaTambahan: number;
  diskon: number;
  jatuhTempo: string;
}

interface PropertySettings {
  infoRekening?: { namaBank: string; nomorRekening: string; atasNama: string } | null;
  aturanDenda?: LateFineRule;
  templateWa?: string;
  modeJatuhTempo?: "serentak" | "tanggal_masuk";
}

type ManagedInvoiceUpdatePayload = Partial<
  Pick<
    ManagedInvoice,
    "periode" | "siklusSewa" | "biayaTambahanLabel" | "biayaTambahan" | "diskon" | "jatuhTempo"
  >
>;

interface PersistedKoslyState {
  account: KosAccount;
  property: KosProperty;
  rooms: RoomRecord[];
  tenants: TenantRecord[];
  invoices: InvoiceRecord[];
  managedInvoices: ManagedInvoice[];
  maintenanceNotes: MaintenanceNote[];
  subscriptionPayments: SubscriptionPaymentRecord[];
  adminAccounts: AdminAccountEntry[];
  onboarding: OnboardingChecklist;
}

interface StoreSnapshot {
  theme: ThemeMode;
  data: PersistedKoslyState;
}

type ServerRecordData = Pick<
  PersistedKoslyState,
  "rooms" | "tenants" | "invoices" | "managedInvoices" | "maintenanceNotes"
>;

type ServerRecordIdMaps = Partial<
  Record<keyof ServerRecordData | "payments", Record<string, string>>
>;
type ServerDeletedRecords = Partial<
  Record<keyof ServerRecordData, string[]>
>;

type SaveResult =
  | { ok: true; idMaps?: ServerRecordIdMaps }
  | { ok: false; error: string };

interface KoslyContextValue {
  theme: ThemeMode;
  isDataLoading: boolean;
  dataLoadError: string | null;
  toggleTheme: () => void;
  account: KosAccount;
  isReadOnly: boolean;
  setAccountStatusPreview: (status: PlanStatus) => void;
  property: KosProperty;
  rooms: RoomRecord[];
  tenants: TenantRecord[];
  invoiceViews: InvoiceView[];
  managedInvoiceViews: ManagedInvoiceView[];
  maintenanceNotes: MaintenanceNote[];
  subscriptionPayments: SubscriptionPaymentRecord[];
  adminAccounts: AdminAccountEntry[];
  onboarding: OnboardingChecklist;
  completeOnboardingTagihan: () => Promise<void>;
  dismissOnboarding: () => Promise<void>;
  markAsPaid: (invoiceId: string, payload: MarkPaidPayload) => Promise<SaveResult>;
  cancelPaidStatus: (invoiceId: string) => void;
  updateInvoiceAdjustment: (
    invoiceId: string,
    payload: InvoiceAdjustmentPayload
  ) => void;
  updateWhatsAppTemplate: (template: string) => void;
  addRoom: (payload: RoomPayload) => Promise<{ ok: boolean; error?: string }>;
  updateRoom: (roomId: string, payload: Partial<RoomPayload>) => Promise<SaveResult>;
  deleteRoom: (roomId: string) => Promise<SaveResult>;
  addTenant: (payload: TenantPayload) => Promise<{ ok: boolean; error?: string }>;
  updateTenant: (tenantId: string, payload: Partial<TenantPayload>) => Promise<SaveResult>;
  deleteTenant: (tenantId: string) => Promise<SaveResult>;
  markTenantMovedOut: (tenantId: string, tglKeluar: string) => Promise<void>;
  addMaintenanceNote: (payload: MaintenancePayload) => Promise<SaveResult>;
  updateMaintenanceNote: (
    noteId: string,
    payload: Partial<MaintenancePayload>
  ) => Promise<SaveResult>;
  deleteMaintenanceNote: (noteId: string) => Promise<SaveResult>;
  updateMaintenanceStatus: (noteId: string, status: MaintenanceStatus) => Promise<void>;
  updatePropertyInfo: (
    namaKos: string,
    alamat: string,
    tanggalJatuhTempoDefault?: number,
    settings?: PropertySettings
  ) => Promise<boolean>;
  updateOwnerProfile: (namaPemilik: string, noWa: string, role?: "pemilik" | "penjaga" | "admin") => Promise<boolean>;
  updateLateFineRule: (rule: LateFineRule) => void;
  renewSubscription: (metode: string) => void;
  adminExtendAccount: (accountId: string) => void;
  adminToggleAccountStatus: (accountId: string) => void;
  createManagedInvoice: (
    payload: ManagedInvoicePayload
  ) => Promise<{ ok: boolean; error?: string }>;
  generateBulkManagedInvoices: (
    periode: string
  ) => Promise<{ createdCount: number; skippedCount: number; error?: string }>;
  markManagedInvoicePaid: (
    invoiceId: string,
    payload: { tanggalBayar: string; metode: BillingPaymentMethod }
  ) => Promise<SaveResult>;
  updateManagedInvoice: (
    invoiceId: string,
    payload: ManagedInvoiceUpdatePayload
  ) => Promise<SaveResult>;
  deleteManagedInvoice: (invoiceId: string) => Promise<SaveResult>;
  subscriptionModalOpen: boolean;
  setSubscriptionModalOpen: (open: boolean) => void;
  refreshSubscription: () => Promise<void>;
  toast: ToastMessage | null;
  showToast: (payload: Omit<ToastMessage, "id">) => void;
  dismissToast: () => void;
  signOut: () => Promise<void>;
}

const KoslyContext = createContext<KoslyContextValue | null>(null);

const STORAGE_KEY_STATE = "kosly_frontend_state_v3";
const STORAGE_KEY_THEME = "kosly_theme";
export const MAX_ROOMS_LIMIT = 40;

let activeUserId: string | null = null;

function getStorageKey(userId?: string | null): string {
  return userId ? `kosly_frontend_state_v3_${userId}` : `${STORAGE_KEY_STATE}_guest`;
}

function getThemeKey(userId?: string | null): string {
  return userId ? `kosly_theme_${userId}` : STORAGE_KEY_THEME;
}

const DEFAULT_DATA: PersistedKoslyState = {
  account: {
    ...INITIAL_ACCOUNT,
    namaPemilik: "",
    email: "",
    noWa: "",
  },
  property: {
    ...INITIAL_PROPERTY,
    namaKos: "Kos Anda",
    alamat: "",
    modeJatuhTempo: "serentak",
    theme: "light",
    infoRekening: {
      namaBank: "",
      nomorRekening: "",
      atasNama: "",
    },
  },
  rooms: [],
  tenants: [],
  invoices: [],
  managedInvoices: [],
  maintenanceNotes: [],
  subscriptionPayments: [],
  adminAccounts: [],
  onboarding: {
    isiNamaKos: false,
    tambahKamar: false,
    tambahPenghuni: false,
    lihatTagihanPertama: false,
    dismissed: false,
  },
};

const SERVER_SNAPSHOT: StoreSnapshot = {
  theme: "light",
  data: DEFAULT_DATA,
};

let clientSnapshot: StoreSnapshot | null = null;
const listeners = new Set<() => void>();

function addOneMonthIso(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const nextMonthIndex = m; // m is 1-based, Date month is 0-based
  const targetYear = nextMonthIndex >= 12 ? y + 1 : y;
  const targetMonthZero = nextMonthIndex % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonthZero + 1, 0).getDate();
  const clampedDay = Math.min(d, daysInTargetMonth);
  const mm = String(targetMonthZero + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${targetYear}-${mm}-${dd}`;
}

function computeLateFine(
  nominalSewa: number,
  jatuhTempo: string,
  rule: LateFineRule,
  paidDate?: string | null
): number {
  if (!rule.aktif) return 0;
  const comparisonDate = paidDate ? paidDate : getWIBToday();
  const hariTerlambat = Math.max(0, diffCalendarDays(comparisonDate, jatuhTempo));
  if (hariTerlambat <= rule.mulaiSetelahHari) return 0;
  if (rule.jenis === "nominal_per_hari") {
    return (hariTerlambat - rule.mulaiSetelahHari) * rule.nilai;
  }
  return Math.round((nominalSewa * rule.nilai) / 100);
}

function recalculateRoomStatuses(
  rooms: RoomRecord[],
  tenants: TenantRecord[],
  maintenanceNotes: MaintenanceNote[]
): RoomRecord[] {
  return deriveRoomStatuses(rooms, tenants, maintenanceNotes);
}

function readClientSnapshot(): StoreSnapshot {
  if (clientSnapshot) return clientSnapshot;
  let theme: ThemeMode = "light";
  let data: PersistedKoslyState = DEFAULT_DATA;

  try {
    const userId = activeUserId;
    const stateKey = getStorageKey(userId);
    const themeKey = getThemeKey(userId);

    if (userId) {
      const namespacedRaw = localStorage.getItem(stateKey);
      if (!namespacedRaw) {
        const legacyRaw = localStorage.getItem(STORAGE_KEY_STATE);
        if (legacyRaw) {
          localStorage.setItem(stateKey, legacyRaw);
          localStorage.removeItem(STORAGE_KEY_STATE);
        }
      } else {
        if (localStorage.getItem(STORAGE_KEY_STATE)) {
          localStorage.removeItem(STORAGE_KEY_STATE);
        }
      }
    }

    const savedTheme = localStorage.getItem(themeKey) || localStorage.getItem(STORAGE_KEY_THEME);
    if (savedTheme === "dark" || savedTheme === "light") {
      theme = savedTheme;
    }

    const raw = localStorage.getItem(stateKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      data = {
        account: { ...DEFAULT_DATA.account, ...(parsed.account ?? {}) },
        property: { ...DEFAULT_DATA.property, ...(parsed.property ?? {}) },
        rooms: parsed.rooms ?? DEFAULT_DATA.rooms,
        tenants: (parsed.tenants ?? DEFAULT_DATA.tenants).map((tenant: TenantRecord) => ({
          ...tenant,
          durasiSewaDefault: normalizeLeaseDuration(tenant.durasiSewaDefault),
        })),
        invoices: parsed.invoices ?? DEFAULT_DATA.invoices,
        managedInvoices: parsed.managedInvoices ?? DEFAULT_DATA.managedInvoices,
        maintenanceNotes: parsed.maintenanceNotes ?? DEFAULT_DATA.maintenanceNotes,
        subscriptionPayments:
          parsed.subscriptionPayments ?? DEFAULT_DATA.subscriptionPayments,
        adminAccounts: parsed.adminAccounts ?? DEFAULT_DATA.adminAccounts,
        onboarding: parsed.onboarding ?? DEFAULT_DATA.onboarding,
      };
    } else {
      data = DEFAULT_DATA;
    }
  } catch {
    data = DEFAULT_DATA;
  }

  clientSnapshot = { theme, data };
  return clientSnapshot;
}

function updateSnapshot(
  updater: (prev: StoreSnapshot) => StoreSnapshot,
  persist = true
) {
  const prev = readClientSnapshot();
  const next = updater(prev);
  clientSnapshot = next;
  if (persist) {
    try {
      const userId = activeUserId;
      localStorage.setItem(getThemeKey(userId), next.theme);
      localStorage.setItem(getStorageKey(userId), JSON.stringify(next.data));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((cb) => cb());
}

function normalizeLeaseDuration(value: unknown): LeaseDurationMonths {
  return value === 3 || value === 6 || value === 12 ? value : 1;
}

function getServerRecordData(value: unknown): ServerRecordData {
  if (!value || typeof value !== "object") {
    throw new Error("Respons data server tidak valid.");
  }
  const data = value as Record<string, unknown>;
  const keys = ["rooms", "tenants", "invoices", "managedInvoices", "maintenanceNotes"] as const;
  for (const key of keys) {
    if (!Array.isArray(data[key])) {
      throw new Error(`Data ${key} dari server tidak valid.`);
    }
  }
  return {
    rooms: data.rooms as RoomRecord[],
    tenants: (data.tenants as TenantRecord[]).map((tenant) => ({
      ...tenant,
      durasiSewaDefault: normalizeLeaseDuration(tenant.durasiSewaDefault),
    })),
    invoices: data.invoices as InvoiceRecord[],
    managedInvoices: data.managedInvoices as ManagedInvoice[],
    maintenanceNotes: data.maintenanceNotes as MaintenanceNote[],
  };
}

function remapServerRecordIds(
  data: ServerRecordData,
  idMaps: ServerRecordIdMaps
): ServerRecordData {
  const mapId = (table: keyof ServerRecordData | "payments", id: string) =>
    idMaps[table]?.[id] ?? id;
  return {
    rooms: data.rooms.map((room) => ({
      ...room,
      id: mapId("rooms", room.id),
    })),
    tenants: data.tenants.map((tenant) => ({
      ...tenant,
      id: mapId("tenants", tenant.id),
      roomId: mapId("rooms", tenant.roomId),
    })),
    invoices: data.invoices.map((invoice) => ({
      ...invoice,
      id: mapId("invoices", invoice.id),
      tenantId: mapId("tenants", invoice.tenantId),
      roomId: mapId("rooms", invoice.roomId),
      payment: invoice.payment
        ? {
            ...invoice.payment,
            id: mapId("payments", invoice.payment.id),
            invoiceId: mapId("invoices", invoice.id),
          }
        : null,
    })),
    managedInvoices: data.managedInvoices.map((invoice) => ({
      ...invoice,
      id: mapId("managedInvoices", invoice.id),
      tenantId: mapId("tenants", invoice.tenantId),
      roomId: mapId("rooms", invoice.roomId),
    })),
    maintenanceNotes: data.maintenanceNotes.map((note) => ({
      ...note,
      id: mapId("maintenanceNotes", note.id),
      roomId: note.roomId ? mapId("rooms", note.roomId) : null,
    })),
  };
}

function mergeById<T extends { id: string }>(preferred: T[], additional: T[]): T[] {
  const merged = [...preferred];
  const included = new Set(preferred.map((item) => item.id));
  for (const item of additional) {
    if (!included.has(item.id)) {
      included.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

function mergeServerRecordData(
  preferred: ServerRecordData,
  additional: ServerRecordData
): ServerRecordData {
  return {
    rooms: mergeById(preferred.rooms, additional.rooms),
    tenants: mergeById(preferred.tenants, additional.tenants),
    invoices: mergeById(preferred.invoices, additional.invoices),
    managedInvoices: mergeById(preferred.managedInvoices, additional.managedInvoices),
    maintenanceNotes: mergeById(preferred.maintenanceNotes, additional.maintenanceNotes),
  };
}

function deriveRecordsRoomStatuses(records: ServerRecordData): ServerRecordData {
  return {
    ...records,
    rooms: deriveRoomStatuses(records.rooms, records.tenants, records.maintenanceNotes),
  };
}

async function requestServerRecordData(
  method: "GET" | "POST" | "PATCH",
  data?: Partial<PersistedKoslyState>,
  patch?: Record<string, unknown>,
  includeSnapshot = false
): Promise<{
  records: ServerRecordData;
  idMaps: ServerRecordIdMaps;
  deleted: ServerDeletedRecords;
  onboarding: OnboardingChecklist | null;
  property: Partial<KosProperty> | null;
}> {
  const startedAt = performance.now();
  try {
    const response = await fetch("/api/data", {
      method,
      cache: "no-store",
      headers: method !== "GET" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST"
        ? JSON.stringify({ data, includeSnapshot })
        : method === "PATCH"
          ? JSON.stringify(patch)
          : undefined,
    });
    const bodyText = await response.text().catch(() => "");
    let result: any = null;
    try {
      result = bodyText ? JSON.parse(bodyText) : null;
    } catch {
      result = null;
    }
    if (isVercelCheckpointResponse(response, bodyText)) {
      throw new Error(VERCEL_CHECKPOINT_MESSAGE);
    }
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || `Gagal ${method === "GET" ? "memuat" : "menyimpan"} data (HTTP ${response.status}).`);
    }
    return {
      records: getServerRecordData(result.data),
      idMaps: result.idMaps && typeof result.idMaps === "object" ? result.idMaps : {},
      deleted: result.deleted && typeof result.deleted === "object" ? result.deleted : {},
      onboarding: result.data.onboarding && typeof result.data.onboarding === "object"
        ? result.data.onboarding as OnboardingChecklist
        : null,
      property: result.data.property && typeof result.data.property === "object"
        ? result.data.property as Partial<KosProperty>
        : null,
    };
  } finally {
    recordClientMeasure(`api-data-${method.toLowerCase()}`, startedAt);
  }
}

async function applyServerRecordPatch(patch: Record<string, unknown>) {
  const result = await requestServerRecordData("PATCH", undefined, patch);
  updateSnapshot((current) => ({
    ...current,
    data: {
      ...current.data,
      ...deriveRecordsRoomStatuses(
        applyServerRecordDelta(
          getServerRecordData(current.data),
          result.records,
          result.idMaps,
          result.deleted
        )
      ),
      onboarding: result.onboarding ?? current.data.onboarding,
      property: result.property
        ? { ...current.data.property, ...result.property }
        : current.data.property,
    },
  }));
}

function applyServerRecordDelta(
  current: ServerRecordData,
  delta: ServerRecordData,
  idMaps: ServerRecordIdMaps = {},
  deleted: ServerDeletedRecords = {}
): ServerRecordData {
  const applyList = <T extends { id: string }>(
    key: keyof ServerRecordData,
    currentRows: T[],
    incoming: T[]
  ) => {
    const map = idMaps[key];
    const removedIds = new Set([
      ...(deleted[key] ?? []),
      ...(map ? Object.entries(map).flatMap(([sourceId, targetId]) => [sourceId, targetId]) : []),
      ...incoming.map((record) => record.id),
    ]);
    return [
      ...currentRows.filter((record) => !removedIds.has(record.id)),
      ...incoming,
    ];
  };
  return {
    rooms: applyList("rooms", current.rooms, delta.rooms),
    tenants: applyList("tenants", current.tenants, delta.tenants),
    invoices: applyList("invoices", current.invoices, delta.invoices),
    managedInvoices: applyList("managedInvoices", current.managedInvoices, delta.managedInvoices),
    maintenanceNotes: applyList("maintenanceNotes", current.maintenanceNotes, delta.maintenanceNotes),
  };
}

function rollbackList<T extends { id: string }>(
  currentRows: T[],
  previousRows: T[],
  candidateRows: T[],
  changedRows: T[]
): T[] {
  const beforeById = new Map(previousRows.map((record) => [record.id, record]));
  const candidateById = new Map(candidateRows.map((record) => [record.id, record]));
  const rows = [...currentRows];
  for (const submitted of changedRows) {
    const optimistic = candidateById.get(submitted.id);
    if (!optimistic) continue;
    const currentIndex = rows.findIndex((record) => record.id === submitted.id);
    if (currentIndex < 0 || JSON.stringify(rows[currentIndex]) !== JSON.stringify(optimistic)) continue;
    const before = beforeById.get(submitted.id);
    if (before) rows[currentIndex] = before;
    else rows.splice(currentIndex, 1);
  }
  return rows;
}

function rollbackOptimisticRecords(
  current: StoreSnapshot,
  previous: StoreSnapshot,
  candidate: StoreSnapshot,
  delta: Partial<ServerRecordData>
): StoreSnapshot {
  const data = {
    ...current.data,
    rooms: rollbackList(
      current.data.rooms, previous.data.rooms, candidate.data.rooms, delta.rooms ?? []
    ),
    tenants: rollbackList(
      current.data.tenants, previous.data.tenants, candidate.data.tenants, delta.tenants ?? []
    ),
    invoices: rollbackList(
      current.data.invoices, previous.data.invoices, candidate.data.invoices, delta.invoices ?? []
    ),
    managedInvoices: rollbackList(
      current.data.managedInvoices, previous.data.managedInvoices,
      candidate.data.managedInvoices, delta.managedInvoices ?? []
    ),
    maintenanceNotes: rollbackList(
      current.data.maintenanceNotes, previous.data.maintenanceNotes,
      candidate.data.maintenanceNotes, delta.maintenanceNotes ?? []
    ),
  };
  if (JSON.stringify(current.data.onboarding) === JSON.stringify(candidate.data.onboarding)) {
    data.onboarding = previous.data.onboarding;
  }
  data.rooms = deriveRoomStatuses(data.rooms, data.tenants, data.maintenanceNotes);
  return { ...current, data };
}

async function saveSnapshotToServer(
  updater: (prev: StoreSnapshot) => StoreSnapshot
): Promise<SaveResult> {
  const previous = readClientSnapshot();
  const candidate = updater(previous);
  const delta: Partial<PersistedKoslyState> = {};
  const recordKeys: (keyof ServerRecordData)[] = [
    "rooms",
    "tenants",
    "invoices",
    "managedInvoices",
    "maintenanceNotes",
  ];
  for (const key of recordKeys) {
    const oldById = new Map(previous.data[key].map((record) => [record.id, record]));
    const changed = candidate.data[key].filter(
      (record) => JSON.stringify(oldById.get(record.id)) !== JSON.stringify(record)
    );
    if (changed.length) {
      (delta as Record<string, unknown>)[key] = changed;
    }
  }
  if (JSON.stringify(previous.data.onboarding) !== JSON.stringify(candidate.data.onboarding)) {
    delta.onboarding = candidate.data.onboarding;
  }
  updateSnapshot(() => candidate, false);
  try {
    const response = await requestServerRecordData("POST", delta);
    const mappedSubmittedRecords = remapServerRecordIds(
      {
        rooms: delta.rooms ?? [],
        tenants: delta.tenants ?? [],
        invoices: delta.invoices ?? [],
        managedInvoices: delta.managedInvoices ?? [],
        maintenanceNotes: delta.maintenanceNotes ?? [],
      },
      response.idMaps
    );
    const confirmedRecords = mergeServerRecordData(
      response.records,
      mappedSubmittedRecords
    );
    updateSnapshot((current) => ({
      ...current,
      data: {
        ...current.data,
        ...deriveRecordsRoomStatuses(
          applyServerRecordDelta(
            getServerRecordData(current.data),
            confirmedRecords,
            response.idMaps,
            response.deleted
          )
        ),
        onboarding: response.onboarding ?? candidate.data.onboarding,
      },
    }));
    return { ok: true, idMaps: response.idMaps };
  } catch (error) {
    updateSnapshot((current) =>
      rollbackOptimisticRecords(current, previous, candidate, delta)
    );
    console.error("Failed to save business records:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Data gagal disimpan ke server.",
    };
  }
}

async function syncServerRecordData(): Promise<void> {
  const remoteResponse = await requestServerRecordData("GET");
  const localData = readClientSnapshot().data;
  const hasLocalRecords =
    localData.rooms.length > 0 ||
    localData.tenants.length > 0 ||
    localData.invoices.length > 0 ||
    localData.managedInvoices.length > 0 ||
    localData.maintenanceNotes.length > 0;
  const remoteHasRecords =
    remoteResponse.records.rooms.length > 0 ||
    remoteResponse.records.tenants.length > 0 ||
    remoteResponse.records.invoices.length > 0 ||
    remoteResponse.records.managedInvoices.length > 0 ||
    remoteResponse.records.maintenanceNotes.length > 0;
  let records = remoteResponse.records;
  if (hasLocalRecords && !remoteHasRecords) {
    const migrationResponse = await requestServerRecordData("POST", localData, undefined, true);
    records = mergeServerRecordData(
      migrationResponse.records,
      remapServerRecordIds(localData, migrationResponse.idMaps)
    );
  }

  updateSnapshot((current) => ({
    ...current,
    data: {
      ...current.data,
      ...records,
      onboarding: remoteResponse.onboarding ?? current.data.onboarding,
      property: remoteResponse.property
        ? { ...current.data.property, ...remoteResponse.property }
        : current.data.property,
    },
    theme: remoteResponse.property?.theme ?? current.theme,
  }));
}

function subscribeStore(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getServerSnapshot(): StoreSnapshot {
  return SERVER_SNAPSHOT;
}

export function KoslyProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending: sessionLoading } = useSession();
  const userId = session?.user?.id || session?.user?.email || null;
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  const [isAdminSession, setIsAdminSession] = useState<boolean | null>(null);
  const sessionStartedAt = useRef<number | null>(null);
  const roomIdAliases = useRef(new Map<string, string>());

  useEffect(() => {
    if (sessionLoading) return;
    if (!userId) {
      setIsAdminSession(false);
      return;
    }

    let cancelled = false;
    fetchSessionRole()
      .then(({ json }) => {
        if (!cancelled) {
          setIsAdminSession(Boolean(json.success && json.user?.isAdmin));
        }
      })
      .catch(() => {
        if (!cancelled) setIsAdminSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionLoading, userId]);

  useEffect(() => {
    if (sessionLoading) {
      if (sessionStartedAt.current === null) sessionStartedAt.current = performance.now();
      return;
    }
    if (sessionStartedAt.current !== null) {
      recordClientMeasure("auth-session", sessionStartedAt.current);
      sessionStartedAt.current = null;
    }
  }, [sessionLoading]);

  useEffect(() => {
    if (activeUserId !== userId) {
      activeUserId = userId;
      roomIdAliases.current.clear();
      clientSnapshot = null;
      updateSnapshot((prev) => ({ ...prev }));
    }
  }, [userId]);

  useEffect(() => {
    if (session?.user?.name) {
      updateSnapshot((prev) => {
        if (!prev.data.account.namaPemilik || prev.data.account.namaPemilik === "Pemilik Kos") {
          return {
            ...prev,
            data: {
              ...prev.data,
              account: {
                ...prev.data.account,
                namaPemilik: session.user.name,
              },
            },
          };
        }
        return prev;
      });
    }
  }, [session?.user?.name]);

  useEffect(() => {
    if (sessionLoading) return;
    if (isAdminSession === null) return;
    if (isAdminSession) {
      setDataLoadError(null);
      setIsDataLoading(false);
      return;
    }
    if (!userId) {
      setDataLoadError(null);
      setIsDataLoading(false);
      return;
    }

    let cancelled = false;
    setDataLoadError(null);
    setIsDataLoading(true);
    const draftStr = typeof window !== "undefined"
      ? localStorage.getItem("kosly_signup_draft")
      : null;
    const syncDraft = draftStr
      ? Promise.resolve().then(async () => {
          try {
            const draft = JSON.parse(draftStr);
            if (draft && (draft.namaPemilik || draft.noWa || draft.namaKos)) {
              const response = await fetch("/api/account/profile", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  namaPemilik: draft.namaPemilik,
                  noWa: draft.noWa,
                  namaKos: draft.namaKos,
                  ...(draft.role === "pemilik" || draft.role === "penjaga" || draft.role === "admin"
                    ? { role: draft.role }
                    : {}),
                }),
              });
              const json = await response.json();
              if (json.success) localStorage.removeItem("kosly_signup_draft");
            }
          } catch (error) {
            console.error("Failed to sync signup profile draft:", error);
          }
        })
      : Promise.resolve();

    void syncDraft.then(() => {
      if (cancelled) return;
      const statusStartedAt = performance.now();
      const statusRequest = fetch("/api/subscription/status")
        .then((response) => response.json())
        .finally(() => recordClientMeasure("api-subscription-status", statusStartedAt));

      void syncServerRecordData()
        .catch((error: unknown) => {
          console.error("Failed to load or migrate business records:", error);
          if (!cancelled) {
            setDataLoadError(
              error instanceof Error
                ? error.message
                : "Data kos gagal dimuat. Periksa koneksi lalu muat ulang halaman."
            );
          }
        })
        .finally(() => {
          if (!cancelled) setIsDataLoading(false);
        });

      void statusRequest.then((json) => {
        if (cancelled) return;
        if (json.success && json.account) {
          updateSnapshot((prev) => ({
            ...prev,
            data: {
              ...prev.data,
              account: {
                ...prev.data.account,
                planStatus: json.account.planStatus,
                planName: json.account.planName,
                trialEndsAt: json.account.trialEndsAt,
                subscriptionEndsAt: json.account.subscriptionEndsAt,
                readOnlySince: json.account.readOnlySince,
                namaPemilik: json.account.namaPemilik || prev.data.account.namaPemilik,
                noWa: json.account.noWa || prev.data.account.noWa,
                trialDays: json.account.trialDays ?? prev.data.account.trialDays,
              },
              property: json.property
                ? { ...prev.data.property, ...json.property }
                : prev.data.property,
              subscriptionPayments: json.payments || prev.data.subscriptionPayments,
            },
            theme: json.property?.theme ?? prev.theme,
          }));
        }
      }).catch((error: unknown) => {
        console.error("Failed to fetch subscription status on provider mount:", error);
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isAdminSession, userId, sessionLoading]);

  const snapshot = useSyncExternalStore(
    subscribeStore,
    readClientSnapshot,
    getServerSnapshot
  );
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((payload: Omit<ToastMessage, "id">) => {
    const id = Date.now();
    setToast({ id, ...payload });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  const { theme, data } = snapshot;
  const {
    account,
    property,
    rooms,
    tenants,
    invoices,
    managedInvoices,
    maintenanceNotes,
    subscriptionPayments,
    adminAccounts,
    onboarding,
  } = data;

  useEffect(() => {
    if (session?.user) {
      updateSnapshot((prev) => {
        const currentAcc = prev.data.account;
        if (
          currentAcc.email === session.user.email &&
          currentAcc.namaPemilik === (session.user.name || currentAcc.namaPemilik)
        ) {
          return prev;
        }
        return {
          ...prev,
          data: {
            ...prev.data,
            account: {
              ...currentAcc,
              email: session.user.email || currentAcc.email,
              namaPemilik: session.user.name || currentAcc.namaPemilik,
            },
          },
        };
      });
    }
  }, [session]);

  const signOut = useCallback(async () => {
    try {
      await betterAuthSignOut();
    } catch {
      // Ignore auth signOut network errors and proceed to clear session
    }
    activeUserId = null;
    clientSnapshot = null;
    showToast({
      title: "Keluar berhasil",
      detail: "Anda telah keluar dari sesi Kosly.",
      tone: "info",
    });
    window.location.href = "/masuk";
  }, [showToast]);

  const toggleTheme = useCallback(() => {
    let nextTheme: ThemeMode = "light";
    updateSnapshot((prev) => {
      nextTheme = prev.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem(STORAGE_KEY_THEME, nextTheme);
      } catch {
        // Ignore
      }
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
      return {
        ...prev,
        theme: nextTheme,
      };
    });
    if (!activeUserId) return;

    applyServerRecordPatch({ property: { theme: nextTheme } }).catch((error) => {
      showToast({
        title: "Tema belum tersimpan ke akun",
        detail: error instanceof Error ? error.message : "Silakan coba lagi.",
        tone: "warning",
      });
    });
  }, [showToast]);

  const isReadOnly = account.planStatus === "read_only";

  const setAccountStatusPreview = useCallback((status: PlanStatus) => {
    updateSnapshot((prev) => ({
      ...prev,
      data: {
        ...prev.data,
        account: {
          ...prev.data.account,
          planStatus: status,
          readOnlySince: status === "read_only" ? "2026-12-03" : null,
        },
      },
    }));
  }, []);

  const completeOnboardingTagihan = useCallback(async () => {
    const onboarding = readClientSnapshot().data.onboarding;
    if (onboarding.lihatTagihanPertama) return;
    try {
      await applyServerRecordPatch({
        onboarding: { ...onboarding, lihatTagihanPertama: true },
      });
    } catch (error) {
      showToast({
        title: "Progres onboarding gagal disimpan",
        detail: error instanceof Error ? error.message : "Silakan coba lagi.",
        tone: "warning",
      });
    }
  }, [showToast]);

  const dismissOnboarding = useCallback(async () => {
    const onboarding = readClientSnapshot().data.onboarding;
    if (onboarding.dismissed) return;
    try {
      await applyServerRecordPatch({ onboarding: { ...onboarding, dismissed: true } });
    } catch (error) {
      showToast({
        title: "Progres onboarding gagal disimpan",
        detail: error instanceof Error ? error.message : "Silakan coba lagi.",
        tone: "warning",
      });
    }
  }, [showToast]);



  const markAsPaid = useCallback(
    async (invoiceId: string, payload: MarkPaidPayload): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const target = invoices.find((inv) => inv.id === invoiceId);
      if (!target) return { ok: false, error: "Tagihan tidak ditemukan." };
      const room = target ? rooms.find((r) => r.id === target.roomId) : undefined;
      const saved = await saveSnapshotToServer((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          invoices: prev.data.invoices.map((inv) => {
            if (inv.id !== invoiceId) return inv;
            const paidDate = payload.tanggalBayar;
            const denda = inv.dendaDisesuaikanManual
              ? (inv.denda ?? 0)
              : computeLateFine(inv.nominalSewa, inv.jatuhTempo, prev.data.property.aturanDenda, paidDate);
            const total = inv.nominalSewa + denda;
            return {
              ...inv,
              status: "lunas",
              denda,
              payment: {
                id: `pay-${inv.id}`,
                invoiceId: inv.id,
                tanggalBayar: payload.tanggalBayar,
                nominal: total,
                metode: payload.metode,
                buktiUrl: payload.buktiUrl ?? null,
                buktiNama: payload.buktiNama ?? null,
              },
            };
          }),
        },
      }));
      if (!saved.ok) return saved;
      if (target) {
        const paidDate = payload.tanggalBayar;
        const denda = target.dendaDisesuaikanManual
          ? (target.denda ?? 0)
          : computeLateFine(target.nominalSewa, target.jatuhTempo, property.aturanDenda, paidDate);
        showToast({
          title: `Tagihan Kamar ${room?.nomor ?? ""} ditandai lunas`,
          detail: `${formatRupiah(target.nominalSewa + denda)} (${
            payload.metode === "transfer" ? "Transfer" : "Tunai"
          })`,
          tone: "success",
        });
      }
      return { ok: true };
    },
    [isReadOnly, invoices, rooms, property.aturanDenda, showToast]
  );

  const cancelPaidStatus = useCallback(
    (invoiceId: string) => {
      if (isReadOnly) return;
      const target = invoices.find((inv) => inv.id === invoiceId);
      const room = target ? rooms.find((r) => r.id === target.roomId) : undefined;
      updateSnapshot((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          invoices: prev.data.invoices.map((inv) => {
            if (inv.id !== invoiceId) return inv;
            const diff = diffCalendarDays(getWIBToday(), inv.jatuhTempo);
            const isOverdue = diff > 0;
            return {
              ...inv,
              status: isOverdue ? "terlambat" : "belum_bayar",
              payment: null,
            };
          }),
        },
      }));
      showToast({
        title: `Status lunas Kamar ${room?.nomor ?? ""} dibatalkan`,
        detail: "Tagihan dikembalikan ke daftar belum bayar.",
        tone: "warning",
      });
    },
    [isReadOnly, invoices, rooms, showToast]
  );

  const updateInvoiceAdjustment = useCallback(
    (invoiceId: string, payload: InvoiceAdjustmentPayload) => {
      if (isReadOnly) return;
      updateSnapshot((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          invoices: prev.data.invoices.map((inv) => {
            if (inv.id !== invoiceId || inv.status === "lunas") return inv;
            return {
              ...inv,
              nominalSewa: Math.max(0, payload.nominalSewa),
              denda: Math.max(0, payload.denda),
              dendaDisesuaikanManual: true,
              catatanPenyesuaian:
                payload.catatanPenyesuaian?.trim() || undefined,
            };
          }),
        },
      }));
      showToast({
        title: "Nominal tagihan diperbarui",
        detail: `Total baru ${formatRupiah(
          Math.max(0, payload.nominalSewa) + Math.max(0, payload.denda)
        )}`,
        tone: "success",
      });
    },
    [isReadOnly, showToast]
  );

  const updateWhatsAppTemplate = useCallback(
    async (template: string) => {
      if (isReadOnly) return;
      try {
        await applyServerRecordPatch({ property: { templateWa: template } });
        showToast({
          title: "Template pesan WhatsApp disimpan",
          detail: "Perubahan langsung diterapkan pada penagihan berikutnya.",
          tone: "success",
        });
      } catch (error) {
        showToast({
          title: "Template pesan WhatsApp gagal disimpan",
          detail: error instanceof Error ? error.message : "Silakan coba lagi.",
          tone: "warning",
        });
      }
    },
    [isReadOnly, showToast]
  );

  const addRoom = useCallback(
    async (payload: RoomPayload): Promise<{ ok: boolean; error?: string }> => {
      if (isReadOnly) {
        return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      }
      if (rooms.length >= MAX_ROOMS_LIMIT) {
        return {
          ok: false,
          error: "Batas maksimal 40 kamar per kos telah tercapai.",
        };
      }
      const trimmed = payload.nomor.trim();
      if (!trimmed) {
        return { ok: false, error: "Nomor atau nama kamar wajib diisi." };
      }
      if (
        rooms.some((r) => r.nomor.toLowerCase() === trimmed.toLowerCase())
      ) {
        return { ok: false, error: `Kamar ${trimmed} sudah terdaftar.` };
      }

      const newRoom: RoomRecord = {
        id: `room-${Date.now()}`,
        nomor: trimmed,
        harga: Math.max(0, payload.harga),
        status: payload.status,
        catatan: payload.catatan?.trim() || undefined,
      };

      const saved = await saveSnapshotToServer((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          rooms: [...prev.data.rooms, newRoom],
          onboarding: { ...prev.data.onboarding, tambahKamar: true },
        },
      }));
      if (!saved.ok) return saved;
      const canonicalRoomId = saved.idMaps?.rooms?.[newRoom.id];
      if (canonicalRoomId) {
        roomIdAliases.current.set(newRoom.id, canonicalRoomId);
      }
      showToast({
        title: `Kamar ${trimmed} ditambahkan`,
        detail: `Tarif ${formatRupiah(newRoom.harga)}/bulan`,
        tone: "success",
      });
      return saved;
    },
    [isReadOnly, rooms, showToast]
  );

  const updateRoom = useCallback(
    async (roomId: string, payload: Partial<RoomPayload>): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      try {
        await applyServerRecordPatch({ roomId, room: payload });
        showToast({ title: "Data kamar diperbarui", tone: "success" });
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Silakan coba lagi.";
        showToast({
          title: "Gagal memperbarui kamar",
          detail: message,
          tone: "warning",
        });
        return { ok: false, error: message };
      }
    },
    [isReadOnly, showToast]
  );

  const deleteRoom = useCallback(
    async (roomId: string): Promise<SaveResult> => {
      if (isReadOnly) {
        return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      }
      const hasActiveTenant = tenants.some(
        (t) => t.roomId === roomId && !t.tglKeluar
      );
      if (hasActiveTenant) {
        return {
          ok: false,
          error:
            "Kamar sedang ditempati penghuni aktif. Tandai penghuni keluar terlebih dahulu.",
        };
      }
      const target = rooms.find((r) => r.id === roomId);
      try {
        await applyServerRecordPatch({ deleteRoomId: roomId });
        showToast({ title: `Kamar ${target?.nomor ?? ""} dihapus`, tone: "info" });
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Kamar gagal dihapus.";
        return { ok: false, error: message };
      }
    },
    [isReadOnly, rooms, tenants, showToast]
  );

  const addTenant = useCallback(
    async (payload: TenantPayload): Promise<{ ok: boolean; error?: string }> => {
      if (isReadOnly) {
        return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      }
      let latestData = readClientSnapshot().data;
      let latestRooms = deriveRoomStatuses(
        latestData.rooms,
        latestData.tenants,
        latestData.maintenanceNotes
      );
      const resolveRoom = (roomId: string) => {
        const canonicalId = roomIdAliases.current.get(roomId) ?? roomId;
        const exactMatch = latestRooms.find((candidate) => candidate.id === canonicalId);
        if (exactMatch || !roomId.startsWith("room-")) return exactMatch;
        const availableRooms = latestRooms.filter(
          (candidate) =>
            candidate.status === "kosong" &&
            !latestData.tenants.some(
              (tenant) => tenant.roomId === candidate.id && !tenant.tglKeluar
            )
        );
        return availableRooms.length === 1 ? availableRooms[0] : undefined;
      };

      let room = resolveRoom(payload.roomId);
      if (!room) {
        try {
          const refreshed = await requestServerRecordData("GET");
          latestData = {
            ...latestData,
            ...refreshed.records,
            property: {
              ...latestData.property,
              ...(refreshed.property ?? {}),
            },
          };
          latestRooms = deriveRoomStatuses(
            latestData.rooms,
            latestData.tenants,
            latestData.maintenanceNotes
          );
          const refreshedRecords = deriveRecordsRoomStatuses(refreshed.records);
          updateSnapshot((current) => ({
            ...current,
            data: {
              ...current.data,
              ...refreshedRecords,
              property: {
                ...current.data.property,
                ...(refreshed.property ?? {}),
              },
            },
          }));
          room = resolveRoom(payload.roomId);
        } catch (error) {
          return {
            ok: false,
            error: `Daftar kamar belum dapat disinkronkan: ${
              error instanceof Error ? error.message : "silakan coba lagi."
            }`,
          };
        }
      }

      if (!room) {
        const availableRooms = latestRooms.filter(
          (candidate) =>
            candidate.status === "kosong" &&
            !latestData.tenants.some(
              (tenant) => tenant.roomId === candidate.id && !tenant.tglKeluar
            )
        );
        return {
          ok: false,
          error: latestRooms.length === 0
            ? "Belum ada kamar yang tersinkron untuk kos ini. Tambahkan kamar terlebih dahulu."
            : availableRooms.length === 0
              ? "Tidak ada kamar kosong yang tersedia. Kosongkan atau tambahkan kamar terlebih dahulu."
              : "Kamar pilihan tidak ditemukan pada kos ini. Pilih kembali kamar kosong dari daftar terbaru.",
        };
      }
      const occupiedByOther = latestData.tenants.some(
        (tenant) => tenant.roomId === room.id && !tenant.tglKeluar
      );
      if (occupiedByOther || room.status === "terisi") {
        return {
          ok: false,
          error: "Satu kamar hanya dapat ditempati satu penghuni aktif.",
        };
      }
      if (room.status !== "kosong") {
        return {
          ok: false,
          error: "Kamar ini sedang dalam perawatan dan belum dapat ditempati.",
        };
      }

      const tenantId = `ten-${Date.now()}`;
      const newTenant: TenantRecord = {
        id: tenantId,
        roomId: room.id,
        nama: payload.nama.trim(),
        noWa: payload.noWa.trim(),
        tglMasuk: payload.tglMasuk,
        hariJatuhTempo: getMoveInDueDay(payload.tglMasuk),
        durasiSewaDefault: payload.durasiSewaDefault,
        tglKeluar: null,
        catatan: payload.catatan?.trim() || undefined,
      };

      const property = latestData.property;
      const dueIso = property.modeJatuhTempo === "tanggal_masuk"
        ? addMonthsClampedToDate(payload.tglMasuk, payload.durasiSewaDefault)
        : dueDateForPeriod("2026-12", property.tanggalJatuhTempoDefault ?? 10);
      const daysUntilDue = diffCalendarDays(dueIso, REFERENCE_TODAY_WIB);
      const shouldCreateInvoice = payload.buatTagihanAwal !== false;
      const newInvoice: InvoiceRecord | null = shouldCreateInvoice
        ? {
            id: `inv-202612-${Date.now()}`,
            tenantId,
            roomId: room.id,
            periode: "2026-12",
            nominalSewa: room.harga,
            denda: computeLateFine(room.harga, dueIso, property.aturanDenda),
            jatuhTempo: dueIso,
            status: daysUntilDue < 0 ? "terlambat" : "belum_bayar",
          }
        : null;

      const saved = await saveSnapshotToServer((prev) => {
        const nextTenants = [newTenant, ...prev.data.tenants];
        const nextRooms = recalculateRoomStatuses(prev.data.rooms, nextTenants, prev.data.maintenanceNotes);
        return {
          ...prev,
          data: {
            ...prev.data,
            tenants: nextTenants,
            rooms: nextRooms,
            invoices: newInvoice
              ? [newInvoice, ...prev.data.invoices]
              : prev.data.invoices,
            onboarding: { ...prev.data.onboarding, tambahPenghuni: true },
          },
        };
      });
      if (!saved.ok) return saved;
      showToast({
        title: `${newTenant.nama} ditempatkan di Kamar ${room.nomor}`,
        detail: newInvoice
          ? "Tagihan Desember 2026 langsung dibuat otomatis."
          : undefined,
        tone: "success",
      });
      return { ok: true };
    },
    [
      isReadOnly,
      showToast,
    ]
  );

  const updateTenant = useCallback(
    async (tenantId: string, payload: Partial<TenantPayload>): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      try {
        await applyServerRecordPatch({ tenantId, tenant: payload });
        showToast({ title: "Data penghuni diperbarui", tone: "success" });
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Silakan coba lagi.";
        showToast({
          title: "Gagal memperbarui penghuni",
          detail: message,
          tone: "warning",
        });
        return { ok: false, error: message };
      }
    },
    [isReadOnly, showToast]
  );

  const deleteTenant = useCallback(
    async (tenantId: string): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      try {
        await applyServerRecordPatch({ deleteTenantId: tenantId });
        showToast({ title: "Data penghuni dihapus", tone: "info" });
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Penghuni gagal dihapus.";
        return { ok: false, error: message };
      }
    },
    [isReadOnly, showToast]
  );

  const markTenantMovedOut = useCallback(
    async (tenantId: string, tglKeluar: string) => {
      if (isReadOnly) return;
      const target = tenants.find((t) => t.id === tenantId);
      const room = target ? rooms.find((r) => r.id === target.roomId) : undefined;
      try {
        await applyServerRecordPatch({ tenantId, tenant: { tglKeluar } });
        if (target) {
          showToast({
            title: `${target.nama} ditandai keluar`,
            detail: `Kamar ${room?.nomor ?? ""} kini berstatus disesuaikan dengan kondisi pemeliharaan/kosong dan riwayat tetap tersimpan.`,
            tone: "info",
          });
        }
      } catch (error) {
        showToast({
          title: "Gagal menyimpan status penghuni",
          detail: error instanceof Error ? error.message : "Silakan coba lagi.",
          tone: "warning",
        });
      }
    },
    [isReadOnly, rooms, tenants, showToast]
  );

  const addMaintenanceNote = useCallback(
    async (payload: MaintenancePayload): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const room = payload.roomId
        ? rooms.find((r) => r.id === payload.roomId)
        : undefined;
      const lokasiLabel = room ? `Kamar ${room.nomor}` : "Area Umum";
      const note: MaintenanceNote = {
        id: `mnt-${Date.now()}`,
        roomId: payload.roomId,
        lokasiLabel,
        judul: payload.judul.trim(),
        deskripsi: payload.deskripsi.trim(),
        tanggalDilaporkan: payload.tanggalDilaporkan,
        status: payload.status,
        biaya: payload.biaya ?? null,
        fotoUrl: payload.fotoUrl ?? null,
        fotoNama: payload.fotoNama ?? null,
      };
      const saved = await saveSnapshotToServer((prev) => {
        const nextNotes = [note, ...prev.data.maintenanceNotes];
        const nextRooms = recalculateRoomStatuses(
          prev.data.rooms,
          prev.data.tenants,
          nextNotes
        );
        return {
          ...prev,
          data: {
            ...prev.data,
            maintenanceNotes: nextNotes,
            rooms: nextRooms,
          },
        };
      });
      if (!saved.ok) return saved;
      showToast({
        title: "Catatan perawatan disimpan",
        detail: `${lokasiLabel} · ${note.judul}`,
        tone: "success",
      });
      return { ok: true };
    },
    [isReadOnly, rooms, showToast]
  );

  const updateMaintenanceNote = useCallback(
    async (noteId: string, payload: Partial<MaintenancePayload>): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const roomId = payload.roomId;
      const room = roomId ? rooms.find((item) => item.id === roomId) : undefined;
      const notePayload = {
        ...payload,
        ...(roomId !== undefined
          ? { lokasiLabel: room ? `Kamar ${room.nomor}` : "Area Umum" }
          : {}),
      };
      try {
        await applyServerRecordPatch({
          maintenanceNoteId: noteId,
          maintenanceNote: notePayload,
        });
        showToast({ title: "Catatan perawatan diperbarui", tone: "success" });
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Silakan coba lagi.";
        showToast({
          title: "Gagal memperbarui catatan perawatan",
          detail: message,
          tone: "warning",
        });
        return { ok: false, error: message };
      }
    },
    [isReadOnly, rooms, showToast]
  );

  const deleteMaintenanceNote = useCallback(
    async (noteId: string): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const target = maintenanceNotes.find((n) => n.id === noteId);
      try {
        await applyServerRecordPatch({ deleteMaintenanceNoteId: noteId });
        showToast({
          title: "Catatan perawatan dihapus",
          detail: target?.judul,
          tone: "info",
        });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Gagal menghapus catatan perawatan.",
        };
      }
    },
    [isReadOnly, maintenanceNotes, showToast]
  );

  const updateMaintenanceStatus = useCallback(
    async (noteId: string, status: MaintenanceStatus) => {
      if (isReadOnly) return;
      const statusLabel =
        status === "dilaporkan"
          ? "Dilaporkan"
          : status === "diproses"
            ? "Diproses"
            : "Selesai";
      try {
        await applyServerRecordPatch({ maintenanceNoteId: noteId, status });
        showToast({
          title: `Status perawatan diubah menjadi ${statusLabel}`,
          tone: "success",
        });
      } catch (error) {
        showToast({
          title: "Gagal menyimpan status perawatan",
          detail: error instanceof Error ? error.message : "Silakan coba lagi.",
          tone: "warning",
        });
      }
    },
    [isReadOnly, showToast]
  );

  const updatePropertyInfo = useCallback(
    async (
      namaKos: string,
      alamat: string,
      tanggalJatuhTempoDefault?: number,
      settings?: PropertySettings
    ): Promise<boolean> => {
      if (isReadOnly) return false;
      try {
        await applyServerRecordPatch({
          property: {
            namaKos: namaKos.trim(),
            alamat: alamat.trim(),
            tanggalJatuhTempoDefault: Math.max(1, Math.min(31, Number(tanggalJatuhTempoDefault) || 10)),
            ...settings,
          },
        });
        return true;
      } catch (error) {
        showToast({
          title: "Gagal menyimpan pengaturan kos",
          detail: error instanceof Error ? error.message : "Silakan coba lagi.",
          tone: "warning",
        });
        return false;
      }
    },
    [isReadOnly, showToast]
  );

  const updateOwnerProfile = useCallback(
    async (namaPemilik: string, noWa: string, role?: "pemilik" | "penjaga" | "admin"): Promise<boolean> => {
      if (isReadOnly) return false;
      try {
        const res = await fetch("/api/account/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ namaPemilik, noWa, ...(role ? { role } : {}) }),
        });
        const json = await res.json();
        if (json.success && json.account) {
          updateSnapshot((prev) => ({
            ...prev,
            data: {
              ...prev.data,
              account: {
                ...prev.data.account,
                namaPemilik: json.account.namaPemilik,
                noWa: json.account.noWa,
                role: json.account.role,
              },
            },
          }));
          showToast({
            title: "Profil pemilik diperbarui & disinkronkan ke DB",
            tone: "success",
          });
          if (role) window.dispatchEvent(new Event("kosly:role-changed"));
          return true;
        } else {
          showToast({
            title: "Gagal memperbarui profil",
            detail: json.error || "Terjadi kesalahan",
            tone: "warning",
          });
          return false;
        }
      } catch (err) {
        console.error("Update owner profile error:", err);
        showToast({
          title: "Gagal menyimpan profil pemilik",
          detail: err instanceof Error ? err.message : "Silakan coba lagi.",
          tone: "warning",
        });
        return false;
      }
    },
    [isReadOnly, showToast]
  );

  const updateLateFineRule = useCallback(
    async (rule: LateFineRule) => {
      if (isReadOnly) return;
      try {
        await applyServerRecordPatch({ property: { lateFineRule: rule } });
      } catch (error) {
        showToast({
          title: "Aturan denda gagal disimpan",
          detail: error instanceof Error ? error.message : "Silakan coba lagi.",
          tone: "warning",
        });
        return;
      }
      updateSnapshot((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          property: {
            ...prev.data.property,
            aturanDenda: rule,
          },
          invoices: prev.data.invoices.map((inv) => {
            if (inv.status === "lunas" || inv.dendaDisesuaikanManual) {
              return inv;
            }
            return {
              ...inv,
              denda: computeLateFine(inv.nominalSewa, inv.jatuhTempo, rule),
            };
          }),
          managedInvoices: prev.data.managedInvoices.map((minv) => {
            if (minv.status === "LUNAS" || minv.receipt != null || minv.dendaDisesuaikanManual) {
              return minv;
            }
            const denda = computeLateFine(minv.hargaSewaDasar, minv.jatuhTempo, rule);
            return {
              ...minv,
              denda,
              totalTagihan: Math.max(0, minv.hargaSewaDasar + minv.biayaTambahan - minv.diskon + denda),
            };
          }),
        },
      }));
      showToast({
        title: "Aturan denda keterlambatan disimpan",
        detail: rule.aktif
          ? "Denda pada tagihan yang sedang terlambat langsung disesuaikan."
          : "Perhitungan denda otomatis dinonaktifkan.",
        tone: "success",
      });
    },
    [isReadOnly, showToast]
  );

  const refreshSubscription = useCallback(async () => {
    try {
      const res = await fetch("/api/subscription/status");
      const json = await res.json();
      if (json.success && json.account) {
        updateSnapshot((prev) => ({
          ...prev,
          data: {
            ...prev.data,
            account: {
              ...prev.data.account,
              planStatus: json.account.planStatus,
              planName: json.account.planName,
              trialEndsAt: json.account.trialEndsAt,
              subscriptionEndsAt: json.account.subscriptionEndsAt,
              readOnlySince: json.account.readOnlySince,
              namaPemilik: json.account.namaPemilik || prev.data.account.namaPemilik,
              noWa: json.account.noWa || prev.data.account.noWa,
              trialDays: json.account.trialDays ?? prev.data.account.trialDays,
            },
            subscriptionPayments: json.payments || prev.data.subscriptionPayments,
          },
        }));
      }
    } catch (err) {
      console.error("refreshSubscription error:", err);
    }
  }, []);

  const renewSubscription = useCallback(
    (metode: string) => {
      updateSnapshot((prev) => {
        const currAcc = prev.data.account;
        const baseEndDate =
          currAcc.planStatus === "aktif"
            ? currAcc.subscriptionEndsAt
            : currAcc.planStatus === "trial"
              ? currAcc.trialEndsAt
              : REFERENCE_TODAY_WIB;
        const nextEndDate = addOneMonthIso(baseEndDate);
        const orderId = `KOSLY-202612-${String(Date.now()).slice(-4)}`;

        const newPayment: SubscriptionPaymentRecord = {
          id: `sub-pay-${Date.now()}`,
          midtransOrderId: orderId,
          status: "berhasil",
          metode,
          nominal: 79000,
          dibayarPada: REFERENCE_TODAY_WIB,
          periodeDitambah: `1 bulan (s.d. ${nextEndDate})`,
        };

        return {
          ...prev,
          data: {
            ...prev.data,
            account: {
              ...currAcc,
              planStatus: "aktif",
              subscriptionEndsAt: nextEndDate,
              readOnlySince: null,
            },
            subscriptionPayments: [
              newPayment,
              ...prev.data.subscriptionPayments,
            ],
          },
        };
      });
      showToast({
        title: "Langganan berhasil diperpanjang 1 bulan",
        detail: "Pembayaran Rp79.000 tercatat dan seluruh fitur aktif.",
        tone: "success",
      });
    },
    [showToast]
  );

  const adminExtendAccount = useCallback(
    (accountId: string) => {
      updateSnapshot((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          adminAccounts: prev.data.adminAccounts.map((acc) => {
            if (acc.id !== accountId) return acc;
            const base = acc.subscriptionEndsAt ?? acc.trialEndsAt ?? REFERENCE_TODAY_WIB;
            return {
              ...acc,
              planStatus: "aktif",
              subscriptionEndsAt: addOneMonthIso(base),
            };
          }),
        },
      }));
      showToast({
        title: "Masa aktif akun diperpanjang manual 1 bulan",
        tone: "success",
      });
    },
    [showToast]
  );

  const adminToggleAccountStatus = useCallback(
    (accountId: string) => {
      updateSnapshot((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          adminAccounts: prev.data.adminAccounts.map((acc) => {
            if (acc.id !== accountId) return acc;
            const nextStatus: PlanStatus =
              acc.planStatus === "read_only" ? "aktif" : "read_only";
            return { ...acc, planStatus: nextStatus };
          }),
        },
      }));
      showToast({
        title: "Status akun operator diperbarui",
        tone: "info",
      });
    },
    [showToast]
  );

  const createManagedInvoice = useCallback(
    async (payload: ManagedInvoicePayload): Promise<{ ok: boolean; error?: string }> => {
      if (isReadOnly) {
        return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      }
      const tenant = tenants.find((t) => t.id === payload.tenantId && !t.tglKeluar);
      if (!tenant) {
        return { ok: false, error: "Penghuni aktif tidak ditemukan." };
      }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(payload.periode)) {
        return { ok: false, error: "Periode tagihan tidak valid." };
      }
      if (!isDueDateWithinCycle(payload.periode, payload.jatuhTempo, payload.siklusSewa)) {
        return { ok: false, error: "Tanggal jatuh tempo harus berada dalam rentang siklus tagihan." };
      }
      const room = rooms.find((r) => r.id === tenant.roomId);
      if (!room) {
        return { ok: false, error: "Kamar penghuni tidak ditemukan." };
      }

      const multiplier = BILLING_CYCLE_MULTIPLIER[payload.siklusSewa];
      const hargaSewaDasar = room.harga * multiplier;
      const biayaTambahan = Math.max(0, payload.biayaTambahan || 0);
      const diskon = Math.max(0, payload.diskon || 0);

      const [yearStr, monthStr] = payload.periode.split("-");
      const diff = diffCalendarDays(getWIBToday(), payload.jatuhTempo);
      const isPastDue = diff > 0;
      const initialDenda = isPastDue ? computeLateFine(hargaSewaDasar, payload.jatuhTempo, property.aturanDenda) : 0;
      const totalTagihan = Math.max(0, hargaSewaDasar + biayaTambahan - diskon + initialDenda);

      let createdNumber = "";
      const saved = await saveSnapshotToServer((prev) => {
        const prefix = `INV/${yearStr}/${monthStr}/`;
        const existingCount = prev.data.managedInvoices.filter((m) =>
          m.invoiceNumber.startsWith(prefix)
        ).length;
        createdNumber = `${prefix}${String(existingCount + 1).padStart(4, "0")}`;

        const nextInvoice: ManagedInvoice = {
          id: `minv-${Date.now()}`,
          invoiceNumber: createdNumber,
          tenantId: tenant.id,
          roomId: room.id,
          periode: payload.periode,
          siklusSewa: payload.siklusSewa,
          hargaSewaDasar,
          biayaTambahanLabel: payload.biayaTambahanLabel?.trim() || undefined,
          biayaTambahan,
          diskon,
          denda: initialDenda,
          totalTagihan,
          jatuhTempo: payload.jatuhTempo,
          status: isPastDue ? "JATUH_TEMPO" : "BELUM_LUNAS",
          receipt: null,
        };

        const alreadyInInvoices = prev.data.invoices.some(
          (i) => i.tenantId === tenant.id && i.periode === payload.periode
        );

        const nextInvoiceRecord: InvoiceRecord | null = alreadyInInvoices
          ? null
          : {
              id: `inv-${nextInvoice.id}`,
              tenantId: tenant.id,
              roomId: room.id,
              periode: payload.periode,
              nominalSewa: hargaSewaDasar,
              denda: initialDenda + biayaTambahan - diskon,
              jatuhTempo: payload.jatuhTempo,
              status: isPastDue ? "terlambat" : "belum_bayar",
              payment: null,
            };

        return {
          ...prev,
          data: {
            ...prev.data,
            managedInvoices: [nextInvoice, ...prev.data.managedInvoices],
            invoices: nextInvoiceRecord
              ? [nextInvoiceRecord, ...prev.data.invoices]
              : prev.data.invoices,
          },
        };
      });
      if (!saved.ok) return saved;

      showToast({
        title: `Tagihan ${createdNumber} dibuat`,
        detail: `Kamar ${room.nomor} · ${tenant.nama} (${formatRupiah(totalTagihan)})`,
        tone: "success",
      });
      return { ok: true };
    },
    [isReadOnly, property.aturanDenda, tenants, rooms, showToast]
  );

  const generateBulkManagedInvoices = useCallback(
    async (
      periode: string
    ): Promise<{ createdCount: number; skippedCount: number; error?: string }> => {
      if (isReadOnly) return { createdCount: 0, skippedCount: 0 };

      let createdCount = 0;
      let skippedCount = 0;

      const saved = await saveSnapshotToServer((prev) => {
        const activeTenants = prev.data.tenants.filter((t) => !t.tglKeluar);
        const roomMap = new Map(prev.data.rooms.map((r) => [r.id, r]));
        const [yearStr, monthStr] = periode.split("-");
        const prefix = `INV/${yearStr}/${monthStr}/`;
        let runningSeq = prev.data.managedInvoices.filter((m) =>
          m.invoiceNumber.startsWith(prefix)
        ).length;

        const generated: ManagedInvoice[] = [];
        const addedInvoices: InvoiceRecord[] = [];

        activeTenants.forEach((tenant) => {
          const alreadyExists = prev.data.managedInvoices.some(
            (m) => m.tenantId === tenant.id && m.periode === periode
          );
          if (alreadyExists) {
            skippedCount += 1;
            return;
          }
          const room = roomMap.get(tenant.roomId);
          if (!room) return;
          const siklusSewa = billingCycleFromDuration(tenant.durasiSewaDefault ?? 1);
          const multiplier = BILLING_CYCLE_MULTIPLIER[siklusSewa];

          runningSeq += 1;
          createdCount += 1;
          const dueDay = prev.data.property.modeJatuhTempo === "tanggal_masuk"
            ? getTenantDueDay(tenant, prev.data.property)
            : prev.data.property.tanggalJatuhTempoDefault ?? 10;
          const jatuhTempo = prev.data.property.modeJatuhTempo === "tanggal_masuk"
            ? dueDateForCycle(periode, dueDay, siklusSewa)
            : dueDateForPeriod(periode, dueDay);
          const diff = diffCalendarDays(getWIBToday(), jatuhTempo);
          const isPastDue = diff > 0;
          const hargaSewaDasar = room.harga * multiplier;
          const denda = isPastDue ? computeLateFine(hargaSewaDasar, jatuhTempo, prev.data.property.aturanDenda) : 0;
          const totalTagihan = Math.max(0, hargaSewaDasar + denda);

          generated.push({
            id: `minv-bulk-${Date.now()}-${runningSeq}`,
            invoiceNumber: `${prefix}${String(runningSeq).padStart(4, "0")}`,
            tenantId: tenant.id,
            roomId: room.id,
            periode,
            siklusSewa,
            hargaSewaDasar,
            biayaTambahan: 0,
            diskon: 0,
            denda,
            totalTagihan,
            jatuhTempo,
            status: isPastDue ? "JATUH_TEMPO" : "BELUM_LUNAS",
            receipt: null,
          });

          const alreadyInInvoices = prev.data.invoices.some(
            (i) => i.tenantId === tenant.id && i.periode === periode
          );
          if (!alreadyInInvoices) {
            addedInvoices.push({
              id: `inv-bulk-${Date.now()}-${runningSeq}`,
              tenantId: tenant.id,
              roomId: room.id,
              periode,
              nominalSewa: hargaSewaDasar,
              denda,
              jatuhTempo,
              status: isPastDue ? "terlambat" : "belum_bayar",
              payment: null,
            });
          }
        });

        return {
          ...prev,
          data: {
            ...prev.data,
            managedInvoices: [...generated, ...prev.data.managedInvoices],
            invoices: [...addedInvoices, ...prev.data.invoices],
          },
        };
      });
      if (!saved.ok) {
        return { createdCount: 0, skippedCount: 0, error: saved.error };
      }

      showToast({
        title:
          createdCount > 0
            ? `${createdCount} tagihan berhasil dibuat`
            : "Semua penghuni aktif sudah memiliki tagihan",
        detail:
          skippedCount > 0
            ? `${skippedCount} kamar dilewati karena sudah tercatat pada periode ini.`
            : undefined,
        tone: createdCount > 0 ? "success" : "info",
      });

      return { createdCount, skippedCount };
    },
    [isReadOnly, showToast]
  );

  const markManagedInvoicePaid = useCallback(
    async (
      invoiceId: string,
      payload: { tanggalBayar: string; metode: BillingPaymentMethod }
    ): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      if (!managedInvoices.some((invoice) => invoice.id === invoiceId)) {
        return { ok: false, error: "Tagihan tidak ditemukan." };
      }
      let generatedReceiptNo = "";
      let targetRoomNumber = "";
      const syncedInvoiceId = `inv-sync-${Date.now()}`;
      const syncedPaymentId = `pay-sync-${Date.now()}`;

      const saved = await saveSnapshotToServer((prev) => {
        const [yearStr, monthStr] = payload.tanggalBayar.split("-");
        const kwtPrefix = `KWT/${yearStr || "2026"}/${monthStr || "12"}/`;
        const existingReceipts = prev.data.managedInvoices.filter(
          (m) => m.receipt && m.receipt.receiptNumber.startsWith(kwtPrefix)
        ).length;
        generatedReceiptNo = `${kwtPrefix}${String(existingReceipts + 1).padStart(
          4,
          "0"
        )}`;

        let targetMinv: ManagedInvoice | undefined;
        const nextList = prev.data.managedInvoices.map((inv) => {
          if (inv.id !== invoiceId) return inv;
          targetMinv = inv;
          const room = prev.data.rooms.find((r) => r.id === inv.roomId);
          targetRoomNumber = room?.nomor ?? "";
          const paidDate = payload.tanggalBayar;
          const denda = inv.dendaDisesuaikanManual 
            ? (inv.denda ?? 0) 
            : computeLateFine(inv.hargaSewaDasar, inv.jatuhTempo, prev.data.property.aturanDenda, paidDate);
          const totalTagihan = Math.max(0, inv.hargaSewaDasar + inv.biayaTambahan - inv.diskon + denda);

          return {
            ...inv,
            status: "LUNAS" as const,
            denda,
            totalTagihan,
            receipt: {
              receiptNumber: generatedReceiptNo,
              tanggalBayar: payload.tanggalBayar,
              metode: payload.metode,
              nominalDibayar: totalTagihan,
            },
          };
        });

        const nextInvoices = prev.data.invoices.map((inv) => {
          if (targetMinv && inv.tenantId === targetMinv.tenantId && inv.periode === targetMinv.periode) {
            return {
              ...inv,
              status: "lunas" as const,
              denda: targetMinv.denda ?? inv.denda,
              payment: {
                id: `pay-${inv.id}`,
                invoiceId: inv.id,
                tanggalBayar: payload.tanggalBayar,
                nominal: targetMinv.totalTagihan,
                metode: (payload.metode.toLowerCase().includes("transfer") || payload.metode.toLowerCase().includes("qris") ? "transfer" : "tunai") as PaymentMethod,
                buktiUrl: null,
                buktiNama: null,
              },
            };
          }
          return inv;
        });

        let finalInvoices = nextInvoices;
        if (targetMinv && !nextInvoices.some((i) => i.tenantId === targetMinv!.tenantId && i.periode === targetMinv!.periode)) {
          finalInvoices = [
            {
              id: syncedInvoiceId,
              tenantId: targetMinv.tenantId,
              roomId: targetMinv.roomId,
              periode: targetMinv.periode,
              nominalSewa: targetMinv.hargaSewaDasar,
              denda: targetMinv.denda ?? (targetMinv.biayaTambahan - targetMinv.diskon),
              jatuhTempo: targetMinv.jatuhTempo,
              status: "lunas" as const,
              payment: {
                id: syncedPaymentId,
                invoiceId: syncedInvoiceId,
                tanggalBayar: payload.tanggalBayar,
                nominal: targetMinv.totalTagihan,
                metode: (payload.metode.toLowerCase().includes("transfer") || payload.metode.toLowerCase().includes("qris") ? "transfer" : "tunai") as PaymentMethod,
                buktiUrl: null,
                buktiNama: null,
              },
            },
            ...nextInvoices,
          ];
        }

        return {
          ...prev,
          data: {
            ...prev.data,
            managedInvoices: nextList,
            invoices: finalInvoices,
          },
        };
      });
      if (!saved.ok) return saved;

      showToast({
        title: `Tagihan Kamar ${targetRoomNumber} Lunas`,
        detail: `Kwitansi ${generatedReceiptNo} (${payload.metode}) siap dilihat & dicetak.`,
        tone: "success",
      });
      return { ok: true };
    },
    [isReadOnly, managedInvoices, showToast]
  );

  const updateManagedInvoice = useCallback(
    async (
      invoiceId: string,
      payload: ManagedInvoiceUpdatePayload
    ): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const invoice = managedInvoices.find((item) => item.id === invoiceId);
      if (!invoice) return { ok: false, error: "Tagihan tidak ditemukan." };
      if (invoice.receipt || invoice.status === "LUNAS") {
        return { ok: false, error: "Tagihan lunas tidak dapat diubah." };
      }
      try {
        await applyServerRecordPatch({ managedInvoiceId: invoiceId, managedInvoice: payload });
        showToast({ title: "Tagihan diperbarui", tone: "success" });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Tagihan gagal diperbarui.",
        };
      }
    },
    [isReadOnly, managedInvoices, showToast]
  );

  const deleteManagedInvoice = useCallback(
    async (invoiceId: string): Promise<SaveResult> => {
      if (isReadOnly) return { ok: false, error: "Akun dalam mode baca saja (read-only)." };
      const invoice = managedInvoices.find((item) => item.id === invoiceId);
      if (!invoice) return { ok: false, error: "Tagihan tidak ditemukan." };
      if (invoice.receipt || invoice.status === "LUNAS") {
        return { ok: false, error: "Tagihan lunas tidak dapat dihapus agar rekap tetap utuh." };
      }
      try {
        await applyServerRecordPatch({ deleteManagedInvoiceId: invoiceId });
        showToast({ title: "Tagihan dihapus", tone: "info" });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "Tagihan gagal dihapus.",
        };
      }
    },
    [isReadOnly, managedInvoices, showToast]
  );

  const invoiceViews = useMemo<InvoiceView[]>(() => {
    const roomMap = new Map(rooms.map((r) => [r.id, r]));
    const tenantMap = new Map(tenants.map((t) => [t.id, t]));
    const today = getWIBToday();

    return invoices.map((inv) => {
      const room = roomMap.get(inv.roomId);
      const tenant = tenantMap.get(inv.tenantId);
      const isPaid = inv.status === "lunas" || inv.payment != null;
      const paidDate = inv.payment?.tanggalBayar;
      const comparisonDate = isPaid && paidDate ? paidDate : today;
      const diff = diffCalendarDays(comparisonDate, inv.jatuhTempo);
      const hariTerlambat = diff > 0 ? diff : 0;
      const daysUntilDue = diff < 0 ? Math.abs(diff) : 0;

      let denda = inv.denda ?? 0;
      if (!inv.dendaDisesuaikanManual) {
        denda = computeLateFine(
          inv.nominalSewa,
          inv.jatuhTempo,
          property.aturanDenda,
          isPaid ? paidDate : undefined
        );
      }

      const status: InvoiceStatus = isPaid
        ? "lunas"
        : hariTerlambat > 0
        ? "terlambat"
        : "belum_bayar";

      return {
        ...inv,
        status,
        denda,
        namaPenghuni: tenant?.nama ?? "Penghuni",
        noWa: tenant?.noWa ?? "",
        nomorKamar: room?.nomor ?? "-",
        hargaKamarAsli: room?.harga ?? inv.nominalSewa,
        totalTagihan: inv.nominalSewa + denda,
        hariTerlambat,
        hariMenujuJatuhTempo: daysUntilDue,
      };
    });
  }, [invoices, rooms, tenants, property.aturanDenda]);

  const managedInvoiceViews = useMemo<ManagedInvoiceView[]>(() => {
    const roomMap = new Map(rooms.map((r) => [r.id, r]));
    const tenantMap = new Map(tenants.map((t) => [t.id, t]));
    const today = getWIBToday();

    return managedInvoices.map((inv) => {
      const room = roomMap.get(inv.roomId);
      const tenant = tenantMap.get(inv.tenantId);
      const isPaid = inv.status === "LUNAS" || inv.receipt != null;
      const paidDate = inv.receipt?.tanggalBayar;
      const comparisonDate = isPaid && paidDate ? paidDate : today;
      const diff = diffCalendarDays(comparisonDate, inv.jatuhTempo);
      const hariTerlambat = diff > 0 ? diff : 0;
      const daysUntilDue = diff < 0 ? Math.abs(diff) : 0;

      const status: BillingInvoiceStatus = isPaid
        ? "LUNAS"
        : hariTerlambat > 0
        ? "JATUH_TEMPO"
        : "BELUM_LUNAS";

      let denda = inv.denda ?? 0;
      if (!inv.dendaDisesuaikanManual) {
        denda = computeLateFine(
          inv.hargaSewaDasar,
          inv.jatuhTempo,
          property.aturanDenda,
          isPaid ? paidDate : undefined
        );
      }

      const totalTagihan = Math.max(
        0,
        inv.hargaSewaDasar + inv.biayaTambahan - inv.diskon + denda
      );

      return {
        ...inv,
        status,
        denda,
        hariTerlambat,
        totalTagihan,
        namaPenghuni: tenant?.nama ?? "Penghuni",
        noWa: tenant?.noWa ?? "",
        nomorKamar: room?.nomor ?? "-",
      };
    });
  }, [managedInvoices, rooms, tenants, property.aturanDenda]);

  const value = useMemo<KoslyContextValue>(
    () => ({
      theme,
      isDataLoading,
      dataLoadError,
      toggleTheme,
      account,
      isReadOnly,
      setAccountStatusPreview,
      property,
      rooms,
      tenants,
      invoiceViews,
      managedInvoiceViews,
      maintenanceNotes,
      subscriptionPayments,
      adminAccounts,
      onboarding,
      completeOnboardingTagihan,
      dismissOnboarding,
      markAsPaid,
      cancelPaidStatus,
      updateInvoiceAdjustment,
      updateWhatsAppTemplate,
      addRoom,
      updateRoom,
      deleteRoom,
      addTenant,
      updateTenant,
      deleteTenant,
      markTenantMovedOut,
      addMaintenanceNote,
      updateMaintenanceNote,
      deleteMaintenanceNote,
      updateMaintenanceStatus,
      updatePropertyInfo,
      updateOwnerProfile,
      updateLateFineRule,
      renewSubscription,
      adminExtendAccount,
      adminToggleAccountStatus,
      createManagedInvoice,
      generateBulkManagedInvoices,
      markManagedInvoicePaid,
      updateManagedInvoice,
      deleteManagedInvoice,
      subscriptionModalOpen,
      setSubscriptionModalOpen,
      refreshSubscription,
      toast,
      showToast,
      dismissToast,
      signOut,
    }),
    [
      theme,
      isDataLoading,
      dataLoadError,
      toggleTheme,
      account,
      isReadOnly,
      setAccountStatusPreview,
      property,
      rooms,
      tenants,
      invoiceViews,
      managedInvoiceViews,
      maintenanceNotes,
      subscriptionPayments,
      adminAccounts,
      onboarding,
      completeOnboardingTagihan,
      dismissOnboarding,
      markAsPaid,
      cancelPaidStatus,
      updateInvoiceAdjustment,
      updateWhatsAppTemplate,
      addRoom,
      updateRoom,
      deleteRoom,
      addTenant,
      updateTenant,
      deleteTenant,
      markTenantMovedOut,
      addMaintenanceNote,
      updateMaintenanceNote,
      deleteMaintenanceNote,
      updateMaintenanceStatus,
      updatePropertyInfo,
      updateOwnerProfile,
      updateLateFineRule,
      renewSubscription,
      adminExtendAccount,
      adminToggleAccountStatus,
      createManagedInvoice,
      generateBulkManagedInvoices,
      markManagedInvoicePaid,
      updateManagedInvoice,
      deleteManagedInvoice,
      subscriptionModalOpen,
      setSubscriptionModalOpen,
      refreshSubscription,
      toast,
      showToast,
      dismissToast,
      signOut,
    ]
  );

  return (
    <KoslyContext.Provider value={value}>{children}</KoslyContext.Provider>
  );
}

export function useKosly() {
  const ctx = useContext(KoslyContext);
  if (!ctx) {
    throw new Error("useKosly must be used inside KoslyProvider");
  }
  return ctx;
}
