"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useKosly } from "@/context/KoslyContext";
import { formatPeriodLabel, formatRupiah, REFERENCE_TODAY_WIB } from "@/lib/format";
import { InvoiceView, PaymentMethod } from "@/types/kosly";
import { UploadIcon, XIcon } from "@/components/Icons";

interface PaymentModalProps {
  invoice: InvoiceView | null;
  onClose: () => void;
}

import { processKoslyImageUpload } from "@/lib/imageUpload";

function PaymentModalForm({
  invoice,
  onClose,
}: {
  invoice: InvoiceView;
  onClose: () => void;
}) {
  const { markAsPaid, isReadOnly } = useKosly();
  const [tanggalBayar, setTanggalBayar] = useState(() => new Date().toISOString().split("T")[0]);
  const [metode, setMetode] = useState<PaymentMethod>("transfer");
  const [buktiUrl, setBuktiUrl] = useState<string | null>(null);
  const [buktiNama, setBuktiNama] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { dataUrl, fileName } = await processKoslyImageUpload(file);
      setBuktiUrl(dataUrl);
      setBuktiNama(fileName);
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : "Foto gagal diproses. Silakan pilih foto lain."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSaveError(null);
    setSaving(true);
    try {
      const result = await markAsPaid(invoice.id, {
        tanggalBayar,
        metode,
        buktiUrl,
        buktiNama,
      });
      if (!result.ok) {
        setSaveError(result.error || "Pembayaran gagal disimpan.");
        return;
      }
      onClose();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Pembayaran gagal disimpan.");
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
      aria-labelledby="payment-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="payment-modal-title" className="text-[20px] font-bold leading-snug">
              Tandai Tagihan Lunas
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Kamar {invoice.nomorKamar} · {invoice.namaPenghuni} ·{" "}
              {formatPeriodLabel(invoice.periode)}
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
          {saveError && (
            <p className="text-[13px] font-medium" style={{ color: "var(--status-terlambat-text)" }}>
              {saveError}
            </p>
          )}
          <div className="kosly-card p-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                Total dibayarkan penuh
              </span>
              <span className="text-[20px] font-extrabold tabular-nums">
                {formatRupiah(invoice.totalTagihan)}
              </span>
            </div>
            {invoice.denda > 0 && (
              <p className="text-[13px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
                Termasuk sewa {formatRupiah(invoice.nominalSewa)} dan denda{" "}
                {formatRupiah(invoice.denda)}.
              </p>
            )}
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Pencatatan berlaku untuk pelunasan penuh satu tagihan.
            </p>
          </div>

          <div>
            <label htmlFor="tgl-bayar" className="block text-[14px] font-semibold mb-1.5">
              Tanggal bayar
            </label>
            <input
              id="tgl-bayar"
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
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { value: "transfer", label: "Transfer bank / QRIS" },
                  { value: "tunai", label: "Tunai langsung" },
                ] as const
              ).map((opt) => {
                const active = metode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMetode(opt.value)}
                    className="min-h-[44px] px-3 py-2 rounded-[10px] border text-left text-[14px] font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--bg-card)" : "var(--bg-surface)",
                      borderColor: active ? "var(--brand-secondary)" : "var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-[14px] font-semibold mb-1.5">
              Foto bukti bayar (opsional)
            </span>
            {!buktiUrl ? (
              <label
                className="flex flex-col items-center justify-center gap-2 p-4 rounded-[12px] border border-dashed cursor-pointer text-center"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-card)",
                }}
              >
                <UploadIcon className="w-5 h-5" />
                <span className="text-[14px] font-semibold">
                  Pilih foto bukti bayar
                </span>
                <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  Format JPG atau PNG, maksimal 2 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="kosly-card p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold truncate">
                    {buktiNama ?? "Bukti pembayaran"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBuktiUrl(null);
                      setBuktiNama(null);
                    }}
                    className="kosly-btn-outline-sm"
                  >
                    Hapus foto
                  </button>
                </div>
                <Image
                  src={buktiUrl}
                  alt="Pratinjau foto bukti bayar"
                  width={420}
                  height={320}
                  unoptimized
                  className="w-full max-h-48 object-contain rounded-[10px] border"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                />
              </div>
            )}
            {fileError && (
              <p className="text-[13px] mt-1.5 font-medium" style={{ color: "var(--status-terlambat-text)" }}>
                {fileError}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline w-full sm:w-auto">
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadOnly || saving}
              className="kosly-btn-primary w-full sm:w-auto disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Pembayaran"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PaymentModal({ invoice, onClose }: PaymentModalProps) {
  if (!invoice) return null;
  return <PaymentModalForm key={invoice.id} invoice={invoice} onClose={onClose} />;
}
