"use client";

import React, { useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import { formatPeriodLabel, formatRupiah } from "@/lib/format";
import { InvoiceView } from "@/types/kosly";
import { XIcon } from "@/components/Icons";

interface EditInvoiceModalProps {
  invoice: InvoiceView | null;
  onClose: () => void;
}

function EditInvoiceForm({
  invoice,
  onClose,
}: {
  invoice: InvoiceView;
  onClose: () => void;
}) {
  const { updateInvoiceAdjustment, isReadOnly } = useKosly();
  const [nominalSewa, setNominalSewa] = useState(() =>
    String(invoice.nominalSewa)
  );
  const [denda, setDenda] = useState(() => String(invoice.denda));
  const [catatan, setCatatan] = useState(
    () => invoice.catatanPenyesuaian ?? ""
  );

  const sewaValue = Math.max(0, Number(nominalSewa) || 0);
  const dendaValue = Math.max(0, Number(denda) || 0);
  const previewTotal = sewaValue + dendaValue;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    updateInvoiceAdjustment(invoice.id, {
      nominalSewa: sewaValue,
      denda: dendaValue,
      catatanPenyesuaian: catatan,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-invoice-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <h2 id="edit-invoice-title" className="text-[20px] font-bold leading-snug">
              Sesuaikan Tagihan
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
          <div>
            <label htmlFor="edit-sewa" className="block text-[14px] font-semibold mb-1.5">
              Nominal sewa (Rp)
            </label>
            <input
              id="edit-sewa"
              type="number"
              min={0}
              step={1000}
              value={nominalSewa}
              onChange={(e) => setNominalSewa(e.target.value)}
              required
              className="kosly-input tabular-nums"
            />
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Harga kamar standar: {formatRupiah(invoice.hargaKamarAsli)}. Anda dapat mengurangi atau menyesuaikan sebelum tagihan lunas.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="edit-denda" className="block text-[14px] font-semibold">
                Denda keterlambatan (Rp)
              </label>
              {dendaValue > 0 && (
                <button
                  type="button"
                  onClick={() => setDenda("0")}
                  className="text-[13px] font-semibold cursor-pointer"
                  style={{ color: "var(--brand-secondary)" }}
                >
                  Hapus denda
                </button>
              )}
            </div>
            <input
              id="edit-denda"
              type="number"
              min={0}
              step={1000}
              value={denda}
              onChange={(e) => setDenda(e.target.value)}
              required
              className="kosly-input tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="edit-catatan" className="block text-[14px] font-semibold mb-1.5">
              Catatan penyesuaian (opsional)
            </label>
            <input
              id="edit-catatan"
              type="text"
              placeholder="Misalnya: Potongan perbaikan lampu kamar"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="kosly-input"
            />
          </div>

          <div className="kosly-card p-4 flex items-center justify-between gap-4">
            <span className="text-[14px] font-semibold" style={{ color: "var(--text-muted)" }}>
              Total tagihan baru
            </span>
            <span className="text-[20px] font-extrabold tabular-nums">
              {formatRupiah(previewTotal)}
            </span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="kosly-btn-outline w-full sm:w-auto">
              Batal
            </button>
            <button type="submit" disabled={isReadOnly} className="kosly-btn-primary w-full sm:w-auto">
              Simpan Perubahan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditInvoiceModal({ invoice, onClose }: EditInvoiceModalProps) {
  if (!invoice) return null;
  return <EditInvoiceForm key={invoice.id} invoice={invoice} onClose={onClose} />;
}
