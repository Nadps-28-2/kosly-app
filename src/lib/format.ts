import { BillingCycle, InvoiceView, ManagedInvoiceView } from "@/types/kosly";

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const SHORT_MONTH_NAMES_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** Get current date in WIB (UTC+7) formatted as YYYY-MM-DD using new Date(). */
export function getWIBToday(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibDate = new Date(utc + 7 * 3600000);
  const y = wibDate.getFullYear();
  const m = String(wibDate.getMonth() + 1).padStart(2, "0");
  const d = String(wibDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Get current period in WIB formatted as YYYY-MM using new Date(). */
export function getCurrentWIBPeriod(): string {
  return getWIBToday().slice(0, 7);
}

/**
 * Real-time WIB today string. Computed once per module load.
 * All due-day and overdue calculations use this instead of a hardcoded date.
 */
export const REFERENCE_TODAY_WIB: string = getWIBToday();

/** Format integer Rupiah amount without decimals, matching PRD Section 7. */
export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat("id-ID").format(Math.abs(rounded));
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

/** Format YYYY-MM-DD date string to Indonesian short date (e.g. 7 Des 2026). */
export function formatDateID(dateIso: string | Date | null | undefined): string {
  if (!dateIso) return "-";
  const dateStr =
    typeof dateIso === "string"
      ? dateIso
      : dateIso instanceof Date
      ? dateIso.toISOString()
      : String(dateIso);
  const cleanIso = dateStr.split("T")[0];
  const parts = cleanIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const monthLabel = SHORT_MONTH_NAMES_ID[month - 1] ?? "";
  return `${day} ${monthLabel} ${year}`;
}

/** Format YYYY-MM-DD date string to Indonesian full date (e.g. 7 Desember 2026). */
export function formatFullDateID(dateIso: string | Date | null | undefined): string {
  if (!dateIso) return "-";
  const dateStr =
    typeof dateIso === "string"
      ? dateIso
      : dateIso instanceof Date
      ? dateIso.toISOString()
      : String(dateIso);
  const cleanIso = dateStr.split("T")[0];
  const parts = cleanIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const monthLabel = MONTH_NAMES_ID[month - 1] ?? "";
  return `${day} ${monthLabel} ${year}`;
}

/** Format YYYY-MM period string to Indonesian label (e.g. Desember 2026). */
export function formatPeriodLabel(period: string): string {
  const [yearStr, monthStr] = period.split("-");
  const monthIdx = Number(monthStr) - 1;
  const monthLabel = MONTH_NAMES_ID[monthIdx] ?? period;
  return `${monthLabel} ${yearStr}`;
}

/** Calculate whole-day difference (target - base) in calendar days (WIB). */
export function diffCalendarDays(
  targetIso: string | Date | null | undefined,
  baseIso: string | Date | null | undefined
): number {
  if (!targetIso || !baseIso) return 0;
  const targetStr =
    typeof targetIso === "string"
      ? targetIso.split("T")[0]
      : targetIso instanceof Date
      ? targetIso.toISOString().split("T")[0]
      : String(targetIso);
  const baseStr =
    typeof baseIso === "string"
      ? baseIso.split("T")[0]
      : baseIso instanceof Date
      ? baseIso.toISOString().split("T")[0]
      : String(baseIso);

  const [ty, tm, td] = targetStr.split("-").map(Number);
  const [by, bm, bd] = baseStr.split("-").map(Number);
  if ([ty, tm, td, by, bm, bd].some(Number.isNaN)) return 0;

  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const diff = Math.round((targetUtc - baseUtc) / (1000 * 60 * 60 * 24));
  return Number.isNaN(diff) ? 0 : diff;
}

/** Normalize Indonesian phone number to 62... format for wa.me links. */
export function normalizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("62")) {
    return digits;
  }
  return `62${digits}`;
}

/** Build a ready-to-open wa.me URL with URL-encoded pre-filled message. */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppNumber(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Fill owner WhatsApp template without including the Kosly brand name,
 * honoring PRD Section 16 ("Dikirim atas nama pemilik kos; nama Kosly tidak perlu muncul di isi pesan").
 */
export function renderWhatsAppMessage(
  template: string,
  invoice: InvoiceView
): string {
  const periodLabel = formatPeriodLabel(invoice.periode);
  const dueDateLabel = formatFullDateID(invoice.jatuhTempo);
  const totalFormatted = formatRupiah(invoice.totalTagihan);
  const sewaFormatted = formatRupiah(invoice.nominalSewa);
  const dendaFormatted = formatRupiah(invoice.denda);

  let rendered = template
    .replaceAll("{nama}", invoice.namaPenghuni)
    .replaceAll("{kamar}", invoice.nomorKamar)
    .replaceAll("{periode}", periodLabel)
    .replaceAll("{nominal}", totalFormatted)
    .replaceAll("{sewa}", sewaFormatted)
    .replaceAll("{denda}", dendaFormatted)
    .replaceAll("{jatuh_tempo}", dueDateLabel)
    .replaceAll("{tanggal}", dueDateLabel);

  if (invoice.denda > 0 && !template.includes("{denda}")) {
    rendered += `\n\nRincian: sewa kamar ${sewaFormatted} + denda keterlambatan ${dendaFormatted}.`;
  }

  return rendered;
}

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  bulanan: "Bulanan (1 bulan)",
  "3_bulanan": "3 Bulanan (3 bulan)",
  "6_bulanan": "6 Bulanan (6 bulan)",
  tahunan: "Tahunan (12 bulan)",
};

export const BILLING_CYCLE_MULTIPLIER: Record<BillingCycle, number> = {
  bulanan: 1,
  "3_bulanan": 3,
  "6_bulanan": 6,
  tahunan: 12,
};

export function renderManagedBillingWaMessage(inv: ManagedInvoiceView): string {
  const periodLabel = formatPeriodLabel(inv.periode);
  const cycleLabel = BILLING_CYCLE_LABELS[inv.siklusSewa];
  const lines = [
    `Halo ${inv.namaPenghuni}, berikut rincian tagihan sewa kamar ${inv.nomorKamar} (${inv.invoiceNumber}) untuk periode ${periodLabel} (${cycleLabel}):`,
    `- Sewa kamar: ${formatRupiah(inv.hargaSewaDasar)}`,
  ];
  if (inv.biayaTambahan > 0) {
    lines.push(
      `- ${inv.biayaTambahanLabel || "Biaya tambahan"}: ${formatRupiah(inv.biayaTambahan)}`
    );
  }
  if (inv.diskon > 0) {
    lines.push(`- Diskon: -${formatRupiah(inv.diskon)}`);
  }
  lines.push(`Total tagihan: ${formatRupiah(inv.totalTagihan)}`);
  lines.push(`Jatuh tempo: ${formatFullDateID(inv.jatuhTempo)}.`);
  lines.push("Mohon konfirmasi setelah melakukan pembayaran. Terima kasih.");
  return lines.join("\n");
}

export function renderManagedReceiptWaMessage(inv: ManagedInvoiceView): string {
  const periodLabel = formatPeriodLabel(inv.periode);
  const cycleLabel = BILLING_CYCLE_LABELS[inv.siklusSewa];
  const receiptNo = inv.receipt?.receiptNumber ?? "-";
  const paidDate = inv.receipt?.tanggalBayar
    ? formatFullDateID(inv.receipt.tanggalBayar)
    : "-";
  const method = inv.receipt?.metode ?? "-";

  return [
    `Halo ${inv.namaPenghuni}, terima kasih atas pembayaran sewa kamar ${inv.nomorKamar}.`,
    `Kwitansi Digital: ${receiptNo}`,
    `Periode: ${periodLabel} (${cycleLabel})`,
    `Total Lunas: ${formatRupiah(inv.totalTagihan)}`,
    `Tanggal Bayar: ${paidDate} (${method})`,
    `Status: LUNAS. Simpan pesan ini sebagai bukti pembayaran sah.`,
  ].join("\n");
}
