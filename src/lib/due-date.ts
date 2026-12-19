import { KosProperty, TenantRecord } from "@/types/kosly";

type DueDateSettings = Pick<
  KosProperty,
  "modeJatuhTempo" | "tanggalJatuhTempoDefault"
>;

function dayFromDate(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return null;
  }
  return parsed.getUTCDate();
}

export function getTenantDueDay(
  tenant: Pick<TenantRecord, "hariJatuhTempo">,
  settings: DueDateSettings
): number {
  if (settings.modeJatuhTempo === "tanggal_masuk") {
    return Math.min(31, Math.max(1, tenant.hariJatuhTempo));
  }
  return Math.min(31, Math.max(1, settings.tanggalJatuhTempoDefault ?? 10));
}

export function getMoveInDueDay(
  moveInDate: string,
  settings: DueDateSettings
): number {
  if (settings.modeJatuhTempo === "tanggal_masuk") {
    return dayFromDate(moveInDate) ?? Math.min(31, Math.max(1, settings.tanggalJatuhTempoDefault ?? 10));
  }
  return Math.min(31, Math.max(1, settings.tanggalJatuhTempoDefault ?? 10));
}

export function dueDateForPeriod(period: string, day: number): string {
  const [yearText, monthText] = period.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Periode tagihan tidak valid.");
  }
  const lastDay = new Date(year, month, 0).getDate();
  return `${yearText}-${monthText}-${String(Math.min(lastDay, Math.max(1, day))).padStart(2, "0")}`;
}
