"use client";

import React, { useEffect } from "react";
import { useKosly } from "@/context/KoslyContext";
import {
  BILLING_CYCLE_LABELS,
  buildWhatsAppUrl,
  formatFullDateID,
  formatPeriodLabel,
  formatRupiah,
  renderManagedReceiptWaMessage,
} from "@/lib/format";
import { ManagedInvoiceView } from "@/types/kosly";
import {
  ExternalLinkIcon,
  PrinterIcon,
  WhatsAppIcon,
  XIcon,
} from "@/components/Icons";

interface DigitalReceiptModalProps {
  invoice: ManagedInvoiceView | null;
  onClose: () => void;
}

export function DigitalReceiptModal({
  invoice,
  onClose,
}: DigitalReceiptModalProps) {
  const { property, account } = useKosly();

  useEffect(() => {
    if (!invoice) return;
    document.body.classList.add("printing-receipt");
    return () => {
      document.body.classList.remove("printing-receipt");
    };
  }, [invoice]);

  if (!invoice || !invoice.receipt) return null;

  const { receipt } = invoice;
  const waUrl = buildWhatsAppUrl(
    invoice.noWa,
    renderManagedReceiptWaMessage(invoice)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 print:static print:inset-auto print:p-0 print:bg-transparent"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full sm:max-w-xl rounded-t-[16px] sm:rounded-[12px] max-h-[94vh] overflow-y-auto bg-white text-[#04342C] border border-[#D3E3DD] print:border-0 print:max-h-none print:overflow-visible print:w-full">
        {/* Modal Top Toolbar (hidden on print) */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#D3E3DD] bg-[#F7FAF9] no-print">
          <div>
            <h2 id="receipt-modal-title" className="text-[18px] font-bold text-[#04342C]">
              Pratinjau Kwitansi Digital
            </h2>
            <p className="text-[13px] text-[#486860] tabular-nums">
              {receipt.receiptNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[10px] border border-[#D3E3DD] text-[#486860] bg-white cursor-pointer"
            aria-label="Tutup kwitansi"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Clean White Receipt Sheet */}
        <div className="print-receipt-container p-5 sm:p-6 space-y-4 bg-white text-[#04342C] break-inside-avoid page-break-inside-avoid">
          {/* Kos Header + LUNAS Stamp */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-[#D3E3DD]">
            <div className="space-y-1">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[#0F6E56]">
                Kwitansi Pembayaran Kos
              </p>
              <h3 className="text-[22px] font-extrabold text-[#04342C]">
                {property.namaKos}
              </h3>
              <p className="text-[13px] text-[#486860]">{property.alamat}</p>
              <p className="text-[13px] text-[#486860] tabular-nums">
                Pengelola: {account.namaPemilik} · WA: {account.noWa}
              </p>
            </div>

            <div className="flex sm:flex-col sm:items-end justify-between gap-2 shrink-0">
              <span
                className="inline-flex items-center px-3.5 py-1.5 rounded-[10px] text-[14px] font-extrabold tracking-wide uppercase"
                style={{
                  backgroundColor: "#EAF3DE",
                  color: "#27500A",
                  border: "2px solid #27500A",
                }}
              >
                LUNAS
              </span>
              <div className="text-right tabular-nums">
                <p className="text-[12px] text-[#486860]">No. Kwitansi</p>
                <p className="text-[14px] font-bold text-[#04342C]">
                  {receipt.receiptNumber}
                </p>
              </div>
            </div>
          </div>

          {/* Tenant & Payment Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-[12px] bg-[#F1F7F5] border border-[#D3E3DD] text-[14px]">
            <div className="space-y-1.5">
              <div>
                <span className="text-[12px] text-[#486860] block">
                  Diterima dari
                </span>
                <span className="font-bold text-[#04342C]">
                  {invoice.namaPenghuni}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[#486860] block">
                  Nomor Kamar
                </span>
                <span className="font-bold text-[#04342C] tabular-nums">
                  Kamar {invoice.nomorKamar}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[#486860] block">
                  No. Tagihan Referensi
                </span>
                <span className="font-semibold text-[#04342C] tabular-nums">
                  {invoice.invoiceNumber}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <div>
                <span className="text-[12px] text-[#486860] block">
                  Tanggal Pembayaran
                </span>
                <span className="font-bold text-[#04342C] tabular-nums">
                  {formatFullDateID(receipt.tanggalBayar)}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[#486860] block">
                  Periode Sewa
                </span>
                <span className="font-bold text-[#04342C]">
                  {formatPeriodLabel(invoice.periode)} ·{" "}
                  {BILLING_CYCLE_LABELS[invoice.siklusSewa]}
                </span>
              </div>
              <div>
                <span className="text-[12px] text-[#486860] block">
                  Metode Pembayaran
                </span>
                <span className="font-bold text-[#04342C]">
                  {receipt.metode}
                </span>
              </div>
            </div>
          </div>

          {/* Bank / E-Wallet Destination Details */}
          {property.infoRekening && property.infoRekening.nomorRekening && (
            <div className="p-4 rounded-[12px] bg-[#F1F7F5] border border-[#D3E3DD] text-[13px] space-y-1">
              <p className="font-bold text-[#0F6E56]">
                Tujuan Pembayaran (Rekening / E-Wallet):
              </p>
              <p className="font-semibold text-[#04342C]">
                {property.infoRekening.namaBank} · {property.infoRekening.nomorRekening} (a.n. {property.infoRekening.atasNama})
              </p>
            </div>
          )}

          {/* Itemized Breakdown */}
          <div className="border border-[#D3E3DD] rounded-[12px] overflow-hidden">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="bg-[#F1F7F5] border-b border-[#D3E3DD] text-[13px] text-[#486860]">
                  <th className="py-2.5 px-4 font-semibold">Rincian Biaya</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="text-[14px]">
                <tr className="border-b border-[#D3E3DD]">
                  <td className="py-3 px-4">
                    Harga Sewa Kamar {invoice.nomorKamar} (
                    {BILLING_CYCLE_LABELS[invoice.siklusSewa]})
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">
                    {formatRupiah(invoice.hargaSewaDasar)}
                  </td>
                </tr>
                {invoice.biayaTambahan > 0 && (
                  <tr className="border-b border-[#D3E3DD]">
                    <td className="py-3 px-4">
                      {invoice.biayaTambahanLabel || "Biaya Tambahan"}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatRupiah(invoice.biayaTambahan)}
                    </td>
                  </tr>
                )}
                {invoice.diskon > 0 && (
                  <tr className="border-b border-[#D3E3DD]">
                    <td className="py-3 px-4">Diskon / Potongan</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#27500A]">
                      -{formatRupiah(invoice.diskon)}
                    </td>
                  </tr>
                )}
                {invoice.denda > 0 && (
                  <tr className="border-b border-[#D3E3DD]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#82181A]">Denda Keterlambatan</p>
                      <p className="text-[12px] text-[#486860] mt-0.5">
                        Terlambat {invoice.hariTerlambat ?? 0} hari · Jatuh tempo: {formatFullDateID(invoice.jatuhTempo)} · Dibayar: {formatFullDateID(receipt.tanggalBayar)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#82181A]">
                      +{formatRupiah(invoice.denda)}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#F1F7F5]">
                  <td className="py-3.5 px-4 font-bold text-[15px]">
                    Total Dibayarkan
                  </td>
                  <td className="py-3.5 px-4 text-right font-extrabold text-[20px] text-[#0F6E56]">
                    {formatRupiah(receipt.nominalDibayar)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Signature / Footer Note */}
          <div className="flex items-end justify-between gap-4 pt-2 text-[13px] text-[#486860]">
            <p>
              Kwitansi ini diterbitkan secara digital sebagai bukti pembayaran sewa kos yang sah.
            </p>
            <div className="text-right shrink-0">
              <p className="text-[12px]">Diterima oleh,</p>
              <p className="font-bold text-[#04342C] mt-4">
                {account.namaPemilik}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Action Buttons (hidden on print) */}
        <div className="px-6 py-4 border-t border-[#D3E3DD] bg-[#F7FAF9] flex flex-col-reverse sm:flex-row sm:justify-between gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[10px] border border-[#D3E3DD] bg-white text-[#04342C] text-[14px] font-semibold cursor-pointer"
          >
            <PrinterIcon className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>

          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[10px] border border-[#D3E3DD] bg-white text-[#04342C] text-[14px] font-semibold cursor-pointer"
            >
              Tutup
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[10px] bg-[#0F6E56] text-white text-[14px] font-semibold no-underline"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Kirim ke WhatsApp</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
