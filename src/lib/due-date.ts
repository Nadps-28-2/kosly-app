import type {
  BillingCycle,
  KosProperty,
  LeaseDurationMonths,
  TenantRecord,
} from "@/types/kosly";

const CYCLE_MONTHS: Record<BillingCycle, number> = {
  bulanan: 1,
  "3_bulanan": 3,
  "6_bulanan": 6,
  tahunan: 12,
};

export function billingCycleFromDuration(months: number): BillingCycle {
  switch (months) {
    case 3: return "3_bulanan";
    case 6: return "6_bulanan";
    case 12: return "tahunan";
    default: return "bulanan";
  }
}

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
  tenant: Pick<TenantRecord, "hariJatuhTempo" | "tglMasuk">,
  settings: DueDateSettings
): number {
  if (settings.modeJatuhTempo === "tanggal_masuk") {
    const storedDay = tenant.hariJatuhTempo;
    return Number.isInteger(storedDay) && storedDay >= 1 && storedDay <= 31
      ? storedDay
      : dayFromDate(tenant.tglMasuk) ?? 10;
  }
  return Math.min(31, Math.max(1, settings.tanggalJatuhTempoDefault ?? 10));
}

export function getMoveInDueDay(
  moveInDate: string
): number {
  return dayFromDate(moveInDate) ?? 10;
}

export function addMonthsClampedToDate(
  date: string,
  months: LeaseDurationMonths
): string {
  const day = dayFromDate(date);
  if (day === null) throw new Error("Tanggal masuk tidak valid.");
  const [yearText, monthText] = date.split("-");
  const targetMonth = new Date(Date.UTC(
    Number(yearText),
    Number(monthText) - 1 + months,
    1
  ));
  const targetPeriod = `${targetMonth.getUTCFullYear()}-${String(targetMonth.getUTCMonth() + 1).padStart(2, "0")}`;
  return dueDateForPeriod(targetPeriod, day);
}

export function dueDateForPeriod(period: string, day: number): string {
  const [yearText, monthText] = period.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Periode tagihan tidak valid.");
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.min(lastDay, Math.max(1, day));
  return `${yearText}-${monthText}-${String(clampedDay).padStart(2, "0")}`;
}

function periodAfterMonths(period: string, months: number): string {
  const [yearText, monthText] = period.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Periode tagihan tidak valid.");
  }
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function dueDateForCycle(
  period: string,
  day: number,
  cycle: BillingCycle
): string {
  return dueDateForPeriod(periodAfterMonths(period, CYCLE_MONTHS[cycle]), day);
}

export function isDueDateWithinCycle(
  period: string,
  dueDate: string,
  cycle: string
): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return false;
  }
  const months = CYCLE_MONTHS[cycle as BillingCycle];
  if (!months) return false;
  const parsedDate = new Date(`${dueDate}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
    return false;
  }
  const lastPeriod = periodAfterMonths(period, months);
  return dueDate >= `${period}-01` && dueDate <= dueDateForPeriod(lastPeriod, 31);
}
