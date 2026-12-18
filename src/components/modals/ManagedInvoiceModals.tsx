"use client";

import React, { useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import { AVAILABLE_PERIODS } from "@/data/mockKosly";
import {
  BILLING_CYCLE_LABELS,
  BILLING_CYCLE_MULTIPLIER,
  formatPeriodLabel,
  formatRupiah,
  REFERENCE_TODAY_WIB,
} from "@/lib/format";
import {
  BillingCycle,
  BillingPaymentMethod,
  ManagedInvoiceView,
} from "@/types/kosly";
import { XIcon } from "@/components/Icons";

export function CreateManagedInvoiceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { tenants, rooms, createManagedInvoice, isReadOnly } = useKosly();
  const activeTenants = tenants.filter((t) => !t.tglKeluar);
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const [tenantId, setTenantId] = useState(activeTenants[0]?.id ?? "");
  const [periode, setPeriode] = useState("2026-12");
  const [siklusSewa, setSiklusSewa] = useState<BillingCycle>("bulanan");
  const [biayaTambahanLabel, setBiayaTambahanLabel] = useState("");
  const [biayaTambahan, setBiayaTambahan] = useState("0");
  const [diskon, setDiskon] = useState("0");
  const [jatuhTempo, setJatuhTempo] = useState(() => new Date().toISOString().split("T")[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const selectedTenant = activeTenants.find((t) => t.id === tenantId);
  const selectedRoom = selectedTenant
    ? roomMap.get(selectedTenant.roomId)
    : undefined;
  const basePrice =
    (selectedRoom?.harga ?? 0) * BILLING_CYCLE_MULTIPLIER[siklusSewa];
  const extraFee = Math.max(0, Number(biayaTambahan) || 0);
  const discountVal = Math.max(0, Number(diskon) || 0);
  const totalPreview = Math.max(0, basePrice + extraFee - discountVal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await createManagedInvoice({
        tenantId,
        periode,
        siklusSewa,
        biayaTambahanLabel,
        biayaTambahan: extraFee,
        diskon: discountVal,
        jatuhTempo,
      });
      if (!res.ok) {
        setError(res.error ?? "Gagal membuat tagihan.");
        return;
      }
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal membuat tagihan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-minv-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="create-minv-title" className="text-[20px] font-bold">
              Buat Tagihan Baru
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Terhubung langsung dengan kamar dan penghuni aktif.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] border cursor-pointer"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            aria-label="Tutup jendela"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              className="p-3 rounded-[10px] border text-[13px]"
              style={{
                backgroundColor: "var(--status-terlambat-bg)",
                borderColor: "var(--status-terlambat-border)",
                color: "var(--status-terlambat-text)",
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="minv-tenant" className="block text-[14px] font-semibold mb-1.5">
              Pilih penghuni & kamar
            </label>
            <select
              id="minv-tenant"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              required
              className="kosly-input font-semibold"
            >
              {activeTenants.map((t) => {
                const room = roomMap.get(t.roomId);
                return (
                  <option key={t.id} value={t.id}>
                    Kamar {room?.nomor ?? "-"} · {t.nama} (
                    {formatRupiah(room?.harga ?? 0)}/bln)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="minv-periode" className="block text-[14px] font-semibold mb-1.5">
                Periode
              </label>
              <select
                id="minv-periode"
                value={periode}
                onChange={(e) => setPeriode(e.target.value)}
                className="kosly-input font-semibold"
              >
                {AVAILABLE_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="minv-siklus" className="block text-[14px] font-semibold mb-1.5">
                Siklus sewa
              </label>
              <select
                id="minv-siklus"
                value={siklusSewa}
                onChange={(e) => setSiklusSewa(e.target.value as BillingCycle)}
                className="kosly-input font-semibold"
              >
                {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {BILLING_CYCLE_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="minv-extra-label" className="block text-[14px] font-semibold mb-1.5">
                Keterangan biaya tambahan (opsional)
              </label>
              <input
                id="minv-extra-label"
                type="text"
                placeholder="Misal: Laundry, parkir, listrik"
                value={biayaTambahanLabel}
                onChange={(e) => setBiayaTambahanLabel(e.target.value)}
                className="kosly-input"
              />
            </div>

            <div>
              <label htmlFor="minv-extra" className="block text-[14px] font-semibold mb-1.5">
                Nominal biaya tambahan (Rp)
              </label>
              <input
                id="minv-extra"
                type="number"
                min={0}
                step={5000}
                value={biayaTambahan}
                onChange={(e) => setBiayaTambahan(e.target.value)}
                className="kosly-input tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="minv-diskon" className="block text-[14px] font-semibold mb-1.5">
                Diskon (Rp, opsional)
              </label>
              <input
                id="minv-diskon"
                type="number"
                min={0}
                step={5000}
                value={diskon}
                onChange={(e) => setDiskon(e.target.value)}
                className="kosly-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="minv-due" className="block text-[14px] font-semibold mb-1.5">
                Tanggal jatuh tempo
              </label>
              <input
                id="minv-due"
                type="date"
                value={jatuhTempo}
                onChange={(e) => setJatuhTempo(e.target.value)}
                required
                className="kosly-input tabular-nums"
              />
            </div>
          </div>

          <div className="kosly-card p-4 space-y-1.5 tabular-nums text-[13px]">
            <div className="flex justify-between">
              <span style={{ color: "var(--text-muted)" }}>
                Harga sewa ({BILLING_CYCLE_LABELS[siklusSewa]})
              </span>
              <span className="font-semibold">{formatRupiah(basePrice)}</span>
            </div>
            {extraFee > 0 && (
              <div className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>
                  {biayaTambahanLabel || "Biaya tambahan"}
                </span>
                <span className="font-semibold">+{formatRupiah(extraFee)}</span>
              </div>
            )}
            {discountVal > 0 && (
              <div className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>Diskon</span>
                <span className="font-semibold" style={{ color: "var(--status-lunas-text)" }}>
                  -{formatRupiah(discountVal)}
                </span>
              </div>
            )}
            <div
              className="flex justify-between items-center pt-2 border-t text-[16px] font-extrabold"
              style={{ borderColor: "var(--border-color)" }}
            >
              <span>Total Tagihan</span>
              <span>{formatRupiah(totalPreview)}</span>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline">
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadOnly || activeTenants.length === 0 || saving}
              className="kosly-btn-primary disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Tagihan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function BulkGenerateInvoiceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { tenants, generateBulkManagedInvoices, isReadOnly } = useKosly();
  const [periode, setPeriode] = useState("2026-12");
  const [siklusSewa, setSiklusSewa] = useState<BillingCycle>("bulanan");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const activeCount = tenants.filter((t) => !t.tglKeluar).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setError(null);
    setSaving(true);
    try {
      const result = await generateBulkManagedInvoices(periode, siklusSewa);
      if (result.error) {
        setError(result.error);
        return;
      }
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Gagal membuat tagihan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-minv-title"
    >
      <div className="kosly-surface w-full sm:max-w-md rounded-t-[16px] sm:rounded-[12px] p-6 space-y-4">
        <div
          className="flex items-start justify-between gap-4 pb-3 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="bulk-minv-title" className="text-[20px] font-bold">
              Generate Tagihan Sekaligus
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Membuat tagihan untuk seluruh {activeCount} kamar yang sedang terisi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] border cursor-pointer"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            aria-label="Tutup jendela"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-[13px] font-medium" style={{ color: "var(--status-terlambat-text)" }}>
              {error}
            </p>
          )}
          <div>
            <label htmlFor="bulk-periode" className="block text-[14px] font-semibold mb-1.5">
              Periode tagihan
            </label>
            <select
              id="bulk-periode"
              value={periode}
              onChange={(e) => setPeriode(e.target.value)}
              className="kosly-input font-semibold"
            >
              {AVAILABLE_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {formatPeriodLabel(p)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bulk-siklus" className="block text-[14px] font-semibold mb-1.5">
              Siklus sewa default
            </label>
            <select
              id="bulk-siklus"
              value={siklusSewa}
              onChange={(e) => setSiklusSewa(e.target.value as BillingCycle)}
              className="kosly-input font-semibold"
            >
              {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map((key) => (
                <option key={key} value={key}>
                  {BILLING_CYCLE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            Kamar yang sudah memiliki tagihan pada periode terpilih akan dilewati secara otomatis agar tidak terjadi tagihan ganda.
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline">
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadOnly || activeCount === 0 || saving}
              className="kosly-btn-primary disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Generate Tagihan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ManagedPayConfirmModal({
  invoice,
  onClose,
}: {
  invoice: ManagedInvoiceView | null;
  onClose: () => void;
}) {
  const { markManagedInvoicePaid, isReadOnly } = useKosly();
  const [tanggalBayar, setTanggalBayar] = useState(() => new Date().toISOString().split("T")[0]);
  const [metode, setMetode] = useState<BillingPaymentMethod>("Transfer");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!invoice) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setError(null);
    setSaving(true);
    try {
      const result = await markManagedInvoicePaid(invoice.id, { tanggalBayar, metode });
      if (!result.ok) {
        setError(result.error || "Pembayaran gagal disimpan.");
        return;
      }
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Pembayaran gagal disimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="minv-pay-title"
    >
      <div className="kosly-surface w-full sm:max-w-md rounded-t-[16px] sm:rounded-[12px] p-6 space-y-4">
        <div
          className="flex items-start justify-between gap-4 pb-3 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="minv-pay-title" className="text-[20px] font-bold">
              Konfirmasi Pembayaran Lunas
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Kamar {invoice.nomorKamar} · {invoice.namaPenghuni} ·{" "}
              {invoice.invoiceNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] border cursor-pointer"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            aria-label="Tutup jendela"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-[13px] font-medium" style={{ color: "var(--status-terlambat-text)" }}>
              {error}
            </p>
          )}
          <div className="kosly-card p-4 flex items-center justify-between">
            <span className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              Nominal pelunasan
            </span>
            <span className="text-[20px] font-extrabold tabular-nums">
              {formatRupiah(invoice.totalTagihan)}
            </span>
          </div>

          <div>
            <label htmlFor="minv-tgl-bayar" className="block text-[14px] font-semibold mb-1.5">
              Tanggal bayar
            </label>
            <input
              id="minv-tgl-bayar"
              type="date"
              value={tanggalBayar}
              onChange={(e) => setTanggalBayar(e.target.value)}
              required
              className="kosly-input tabular-nums"
            />
          </div>

          <div>
            <span className="block text-[14px] font-semibold mb-1.5">
              Metode pembayaran
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["Transfer", "Tunai", "QRIS"] as const).map((m) => {
                const active = metode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetode(m)}
                    className="min-h-[42px] px-3 rounded-[10px] border text-[14px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-card)"
                        : "var(--bg-surface)",
                      borderColor: active
                        ? "var(--brand-secondary)"
                        : "var(--border-color)",
                    }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            Setelah disimpan, sistem otomatis menerbitkan nomor kwitansi unik dengan format KWT/YYYY/MM/XXXX.
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline">
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadOnly || saving}
              className="kosly-btn-primary disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Tandai Lunas & Terbitkan Kwitansi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
