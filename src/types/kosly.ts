export type PlanStatus = "trial" | "aktif" | "active" | "tenggang" | "read_only";

export type RoomStatus = "terisi" | "kosong" | "perawatan";

export type LeaseDurationMonths = 1 | 3 | 6 | 12;

export type InvoiceStatus = "belum_bayar" | "lunas" | "terlambat";

export type PaymentMethod = "transfer" | "tunai";

export type LateFineType = "nominal_per_hari" | "persentase_sekali";

export type MaintenanceStatus = "dilaporkan" | "diproses" | "selesai";

export interface LateFineRule {
  aktif: boolean;
  jenis: LateFineType;
  nilai: number;
  mulaiSetelahHari: number;
}

export interface KosAccount {
  id: string;
  namaPemilik: string;
  email: string;
  noWa: string;
  planStatus: PlanStatus;
  planName?: string | null;
  trialEndsAt: string;
  subscriptionEndsAt: string;
  readOnlySince: string | null;
  trialDays?: number;
  role?: "pemilik" | "penjaga" | "admin";
}

export interface KosProperty {
  id: string;
  namaKos: string;
  alamat: string;
  aturanDenda: LateFineRule;
  templateWa: string;
  tanggalJatuhTempoDefault?: number;
  modeJatuhTempo?: "serentak" | "tanggal_masuk";
  theme?: "light" | "dark";
  infoRekening?: {
    namaBank: string;
    nomorRekening: string;
    atasNama: string;
  } | null;
}

export interface RoomRecord {
  id: string;
  nomor: string;
  harga: number;
  status: RoomStatus;
  catatan?: string;
}

export interface TenantRecord {
  id: string;
  roomId: string;
  nama: string;
  noWa: string;
  tglMasuk: string;
  hariJatuhTempo: number;
  durasiSewaDefault: LeaseDurationMonths;
  tglKeluar?: string | null;
  catatan?: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  tanggalBayar: string;
  nominal: number;
  metode: PaymentMethod;
  buktiUrl?: string | null;
  buktiNama?: string | null;
}

export interface InvoiceRecord {
  id: string;
  tenantId: string;
  roomId: string;
  periode: string; // YYYY-MM
  nominalSewa: number;
  denda: number;
  dendaDisesuaikanManual?: boolean;
  jatuhTempo: string; // YYYY-MM-DD (WIB)
  status: InvoiceStatus;
  catatanPenyesuaian?: string;
  payment?: PaymentRecord | null;
}

export interface InvoiceView extends InvoiceRecord {
  namaPenghuni: string;
  noWa: string;
  nomorKamar: string;
  hargaKamarAsli: number;
  totalTagihan: number;
  hariTerlambat: number; // > 0 if past due
  hariMenujuJatuhTempo: number; // >= 0 if due today or upcoming
}

export interface MaintenanceNote {
  id: string;
  roomId: string | null; // null means Area Umum
  lokasiLabel: string;
  judul: string;
  deskripsi: string;
  tanggalDilaporkan: string;
  status: MaintenanceStatus;
  biaya?: number | null;
  fotoUrl?: string | null;
  fotoNama?: string | null;
}

export interface SubscriptionPaymentRecord {
  id: string;
  midtransOrderId: string;
  status: "berhasil" | "menunggu" | "gagal";
  metode: string;
  nominal: number;
  dibayarPada: string;
  periodeDitambah: string;
}

export interface AdminAccountEntry {
  id: string;
  namaKos: string;
  namaPemilik: string;
  email: string;
  noWa: string;
  jumlahKamar: number;
  planStatus: PlanStatus;
  trialEndsAt: string;
  subscriptionEndsAt: string | null;
}

export interface OnboardingChecklist {
  isiNamaKos: boolean;
  tambahKamar: boolean;
  tambahPenghuni: boolean;
  lihatTagihanPertama: boolean;
  dismissed: boolean;
}

export type BillingCycle = "bulanan" | "3_bulanan" | "6_bulanan" | "tahunan";

export type BillingInvoiceStatus = "BELUM_LUNAS" | "JATUH_TEMPO" | "LUNAS";

export type BillingPaymentMethod = "Transfer" | "Tunai" | "QRIS";

export interface DigitalReceipt {
  receiptNumber: string; // Format: KWT/YYYY/MM/XXXX
  tanggalBayar: string;
  metode: BillingPaymentMethod;
  nominalDibayar: number;
}

export interface ManagedInvoice {
  id: string;
  invoiceNumber: string; // Format: INV/YYYY/MM/XXXX
  tenantId: string;
  roomId: string;
  periode: string; // YYYY-MM
  siklusSewa: BillingCycle;
  hargaSewaDasar: number;
  biayaTambahanLabel?: string;
  biayaTambahan: number;
  diskon: number;
  denda?: number;
  dendaDisesuaikanManual?: boolean;
  totalTagihan: number;
  jatuhTempo: string;
  status: BillingInvoiceStatus;
  receipt?: DigitalReceipt | null;
}

export interface ManagedInvoiceView extends ManagedInvoice {
  namaPenghuni: string;
  noWa: string;
  nomorKamar: string;
  denda: number;
  hariTerlambat: number;
}
