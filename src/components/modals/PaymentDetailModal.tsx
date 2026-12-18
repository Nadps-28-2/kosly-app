"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useKosly } from "@/context/KoslyContext";
import { formatFullDateID, formatPeriodLabel, formatRupiah } from "@/lib/format";
import { InvoiceView } from "@/types/kosly";
import { StatusBadge } from "@/components/StatusBadge";
import { AlertTriangleIcon, XIcon } from "@/components/Icons";

interface PaymentDetailModalProps {
  invoice: InvoiceView | null;
  onClose: () => void;
}

function PaymentDetailContent({
  invoice,
  onClose,
}: {
  invoice: InvoiceView;
  onClose: () => void;
}) {
  const { cancelPaidStatus, isReadOnly } = useKosly();
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!invoice.payment) return null;

  const handleConfirmCancel = () => {
    if (isReadOnly) return;
    cancelPaidStatus(invoice.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-detail-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div
          className="flex items-start justify-between gap-4 pb-4 border-b"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 id="payment-detail-title" className="text-[20px] font-bold leading-snug">
                Rincian Pembayaran
              </h2>
              <StatusBadge variant="lunas" label="Lunas" />
            </div>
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

        <div className="mt-4 space-y-4">
          <div className="kosly-card p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[14px]">
              <span style={{ color: "var(--text-muted)" }}>Nominal dibayarkan</span>
              <span className="font-extrabold text-[18px] tabular-nums">
                {formatRupiah(invoice.payment.nominal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[14px]">
              <span style={{ color: "var(--text-muted)" }}>Tanggal bayar</span>
              <span className="font-semibold tabular-nums">
                {formatFullDateID(invoice.payment.tanggalBayar)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[14px]">
              <span style={{ color: "var(--text-muted)" }}>Metode pembayaran</span>
              <span className="font-semibold">
                {invoice.payment.metode === "transfer"
                  ? "Transfer bank / QRIS"
                  : "Tunai"}
              </span>
            </div>
          </div>

          <div>
            <p className="text-[14px] font-semibold mb-2">Foto bukti bayar</p>
            {invoice.payment.buktiUrl ? (
              <div className="kosly-card p-3 space-y-2">
                {invoice.payment.buktiNama && (
                  <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                    {invoice.payment.buktiNama}
                  </p>
                )}
                <Image
                  src={invoice.payment.buktiUrl}
                  alt="Foto bukti bayar penghuni"
                  width={420}
                  height={520}
                  unoptimized
                  className="w-full max-h-72 object-contain rounded-[10px] border"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                />
              </div>
            ) : (
              <div className="kosly-card p-4 text-[14px]" style={{ color: "var(--text-muted)" }}>
                Tidak ada foto bukti bayar yang dilampirkan pada pembayaran ini.
              </div>
            )}
          </div>

          {!confirmCancel ? (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => setConfirmCancel(true)}
                className="kosly-btn-outline w-full sm:w-auto"
                style={{ color: "var(--status-terlambat-text)" }}
              >
                Batalkan Status Lunas
              </button>
              <button type="button" onClick={onClose} className="kosly-btn-primary w-full sm:w-auto">
                Tutup
              </button>
            </div>
          ) : (
            <div
              className="p-4 rounded-[12px] border space-y-3"
              style={{
                backgroundColor: "var(--status-terlambat-bg)",
                borderColor: "var(--status-terlambat-border)",
              }}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[14px] font-bold" style={{ color: "var(--status-terlambat-text)" }}>
                    Konfirmasi pembatalan status lunas
                  </p>
                  <p className="text-[13px] mt-0.5" style={{ color: "var(--status-terlambat-text)" }}>
                    Tagihan kamar {invoice.nomorKamar} akan dikembalikan ke status belum bayar atau terlambat.
                  </p>
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="kosly-btn-outline-sm"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  className="min-h-[38px] px-3 rounded-[10px] text-[13px] font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: "var(--status-terlambat-text)",
                    color: "#FFFFFF",
                    borderColor: "transparent",
                  }}
                >
                  Ya, Batalkan Lunas
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PaymentDetailModal({ invoice, onClose }: PaymentDetailModalProps) {
  if (!invoice || !invoice.payment) return null;
  return (
    <PaymentDetailContent key={invoice.id} invoice={invoice} onClose={onClose} />
  );
}
