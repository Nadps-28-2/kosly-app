"use client";

import React, { useMemo, useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import { AVAILABLE_PERIODS } from "@/data/mockKosly";
import {
  BILLING_CYCLE_LABELS,
  formatDateID,
  formatPeriodLabel,
  formatRupiah,
  getCurrentWIBPeriod,
} from "@/lib/format";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { SearchInput } from "@/components/SearchInput";
import {
  CheckCircleIcon,
  ClockIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  PrinterIcon,
} from "@/components/Icons";

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, rows: (string | number)[][]) {
  const csvContent =
    "\uFEFF" +
    rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function RekapPage() {
  const {
    property,
    managedInvoiceViews,
    isReadOnly,
    showToast,
  } = useKosly();

  const [selectedPeriod, setSelectedPeriod] = useState(getCurrentWIBPeriod());
  const [searchQuery, setSearchQuery] = useState("");

  const periodInvoices = useMemo(() => {
    return managedInvoiceViews
      .filter((inv) => inv.periode === selectedPeriod)
      .sort((a, b) => a.nomorKamar.localeCompare(b.nomorKamar));
  }, [managedInvoiceViews, selectedPeriod]);
  const allInvoices = useMemo(
    () => [...managedInvoiceViews].sort((a, b) =>
      a.periode.localeCompare(b.periode) || a.nomorKamar.localeCompare(b.nomorKamar)
    ),
    [managedInvoiceViews]
  );

  const filteredInvoices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return periodInvoices;
    return periodInvoices.filter(
      (inv) =>
        inv.namaPenghuni.toLowerCase().includes(query) ||
        inv.nomorKamar.toLowerCase().includes(query)
    );
  }, [periodInvoices, searchQuery]);

  const recapSummary = useMemo(() => {
    const totalTagihan = periodInvoices.reduce(
      (sum, inv) => sum + inv.totalTagihan,
      0
    );
    const terbayar = periodInvoices.filter((inv) => inv.status === "LUNAS");
    const belum = periodInvoices.filter((inv) => inv.status !== "LUNAS");

    const totalTerbayar = terbayar.reduce(
      (sum, inv) => sum + inv.totalTagihan,
      0
    );
    const totalBelumBayar = belum.reduce(
      (sum, inv) => sum + inv.totalTagihan,
      0
    );

    return {
      totalTagihan,
      totalTerbayar,
      totalBelumBayar,
      countAll: periodInvoices.length,
      countPaid: terbayar.length,
      countUnpaid: belum.length,
    };
  }, [periodInvoices]);

  const handleExportCsv = (allHistory = false) => {
    const exportInvoices = allHistory ? allInvoices : periodInvoices;
    const headers = [
      "No. Invoice",
      "Periode",
      "Siklus Sewa",
      "Kamar",
      "Penghuni",
      "No WhatsApp",
      "Jatuh Tempo",
      "Harga Sewa Dasar",
      "Biaya Tambahan",
      "Diskon",
      "Denda Keterlambatan",
      "Hari Terlambat",
      "Total Tagihan",
      "Status",
      "Tanggal Bayar",
      "Metode Bayar",
      "No. Kwitansi",
    ];
    const rows = exportInvoices.map((inv) => [
      inv.invoiceNumber,
      formatPeriodLabel(inv.periode),
      BILLING_CYCLE_LABELS[inv.siklusSewa],
      inv.nomorKamar,
      inv.namaPenghuni,
      inv.noWa,
      inv.jatuhTempo,
      inv.hargaSewaDasar,
      inv.biayaTambahan,
      inv.diskon,
      inv.denda,
      inv.hariTerlambat,
      inv.totalTagihan,
      inv.status === "LUNAS"
        ? "Lunas"
        : inv.status === "JATUH_TEMPO"
          ? "Jatuh Tempo"
          : "Belum Lunas",
      inv.receipt?.tanggalBayar ?? "-",
      inv.receipt?.metode ?? "-",
      inv.receipt?.receiptNumber ?? "-",
    ]);
    const totalSewa = exportInvoices.reduce((sum, inv) => sum + inv.hargaSewaDasar, 0);
    const totalExtra = exportInvoices.reduce((sum, inv) => sum + inv.biayaTambahan, 0);
    const totalDiskon = exportInvoices.reduce((sum, inv) => sum + inv.diskon, 0);
    const totalDenda = exportInvoices.reduce((sum, inv) => sum + inv.denda, 0);
    const totalTagihan = exportInvoices.reduce((sum, inv) => sum + inv.totalTagihan, 0);
    const summaryRow = [
      "TOTAL", "", "", "", "", "", "",
      totalSewa, totalExtra, totalDiskon, totalDenda, "", totalTagihan,
      "", "", "", "",
    ];
    downloadCsvFile(`rekap-kosly-${allHistory ? "semua-riwayat" : selectedPeriod}.csv`, [headers, ...rows, summaryRow]);
    showToast({
      title: allHistory ? "Seluruh riwayat rekap diunduh (CSV)" : `Rekap ${formatPeriodLabel(selectedPeriod)} diunduh (CSV)`,
      detail: `${exportInvoices.length} baris data penghuni dan tagihan + total.`,
      tone: "success",
    });
  };

  const handleExportPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header: 1 primary CTA (Ekspor CSV) + outline Ekspor PDF */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Rekap & Ekspor
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            Ringkasan tagihan bulanan dan unduhan data {property.namaKos} (CSV & PDF)
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="kosly-btn-outline"
          >
            <PrinterIcon className="w-4 h-4" />
            <span>Ekspor PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(false)}
            className="kosly-btn-primary"
          >
            <DownloadIcon className="w-4 h-4" />
            <span>Ekspor Periode CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(true)}
            className="kosly-btn-outline"
          >
            <FileSpreadsheetIcon className="w-4 h-4" />
            <span>Ekspor Semua CSV</span>
          </button>
        </div>
      </div>

      <div className="no-print space-y-4">
        <AccountStatusBanner />

        {isReadOnly && (
          <div className="kosly-card px-4 py-3 text-[14px]">
            Mode baca saja aktif: Anda tetap dapat mengunduh rekap bulanan maupun seluruh data penghuni, tagihan, dan pembayaran dalam format CSV dan PDF.
          </div>
        )}
      </div>

      <div className="print-rekap-container space-y-6">
        {/* Print-only Header */}
        <div className="hidden print:block pb-4 border-b">
          <h1 className="text-[22px] font-bold">
            Laporan Rekap Bulanan · {property.namaKos}
          </h1>
          <p className="text-[13px]">
            Periode: {formatPeriodLabel(selectedPeriod)} · {property.alamat}
          </p>
        </div>

      {/* 3 Main Recap Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Ringkasan rekap bulanan">
        <div className="kosly-surface p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="kosly-icon-badge">
              <FileSpreadsheetIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              {recapSummary.countAll} tagihan
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total tagihan ({formatPeriodLabel(selectedPeriod)})
            </span>
            <p className="text-[24px] font-extrabold tabular-nums">
              {formatRupiah(recapSummary.totalTagihan)}
            </p>
          </div>
        </div>

        <div className="kosly-surface p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div
              className="kosly-icon-badge"
              style={{
                backgroundColor: "var(--status-lunas-bg)",
                color: "var(--status-lunas-text)",
                borderColor: "var(--status-lunas-border)",
              }}
            >
              <CheckCircleIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              {recapSummary.countPaid} lunas
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total terbayar
            </span>
            <p
              className="text-[24px] font-extrabold tabular-nums"
              style={{ color: "var(--status-lunas-text)" }}
            >
              {formatRupiah(recapSummary.totalTerbayar)}
            </p>
          </div>
        </div>

        <div className="kosly-surface p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div
              className="kosly-icon-badge"
              style={{
                backgroundColor: "var(--status-jatuh-tempo-bg)",
                color: "var(--status-jatuh-tempo-text)",
                borderColor: "var(--status-jatuh-tempo-border)",
              }}
            >
              <ClockIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              {recapSummary.countUnpaid} belum lunas
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total belum bayar
            </span>
            <p
              className="text-[24px] font-extrabold tabular-nums"
              style={{ color: "var(--status-jatuh-tempo-text)" }}
            >
              {formatRupiah(recapSummary.totalBelumBayar)}
            </p>
          </div>
        </div>
      </section>

      {/* Tenant Recap List */}
      <section className="kosly-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
          <div>
            <h2 className="text-[20px] font-bold leading-snug">
              Daftar Rekap per Penghuni
            </h2>
            <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Pilih periode atau unduh seluruh riwayat data ke berkas CSV.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 w-full lg:w-[460px] shrink-0">
            <div className="sm:col-span-7">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari penghuni atau kamar..."
                ariaLabel="Cari penghuni di rekap"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                aria-label="Pilih periode rekap"
                className="kosly-input font-semibold"
              >
                {AVAILABLE_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto kosly-surface">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr
                className="border-b text-[13px]"
                style={{
                  borderColor: "var(--border-color)",
                  color: "var(--text-muted)",
                }}
              >
                <th className="py-3 px-4 font-semibold">Kamar</th>
                <th className="py-3 px-4 font-semibold">Penghuni</th>
                <th className="py-3 px-4 font-semibold">Siklus</th>
                <th className="py-3 px-4 font-semibold text-right">Sewa Dasar</th>
                <th className="py-3 px-4 font-semibold text-right">Tambahan</th>
                <th className="py-3 px-4 font-semibold text-right">Diskon</th>
                <th className="py-3 px-4 font-semibold text-right">Denda</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Pembayaran</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.map((inv) => (
                <tr
                  key={inv.id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: "var(--border-color)" }}
                >
                  <td className="py-3 px-4 font-bold">{inv.nomorKamar}</td>
                  <td className="py-3 px-4 font-semibold">
                    <p>{inv.namaPenghuni}</p>
                    <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{inv.invoiceNumber}</p>
                  </td>
                  <td className="py-3 px-4 text-[13px]" style={{ color: "var(--text-muted)" }}>
                    {BILLING_CYCLE_LABELS[inv.siklusSewa]}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {formatRupiah(inv.hargaSewaDasar)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {inv.biayaTambahan > 0 ? formatRupiah(inv.biayaTambahan) : "-"}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {inv.diskon > 0 ? formatRupiah(inv.diskon) : "-"}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {inv.denda > 0 ? (
                      <div>
                        <span className="font-semibold" style={{ color: "var(--status-terlambat-text)" }}>
                          {formatRupiah(inv.denda)}
                        </span>
                        <p className="text-[11px]" style={{ color: "var(--status-terlambat-text)" }}>
                          ({inv.hariTerlambat}h)
                        </p>
                      </div>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-extrabold">
                    {formatRupiah(inv.totalTagihan)}
                  </td>
                  <td className="py-3 px-4">
                    {inv.status === "LUNAS" && (
                      <StatusBadge variant="lunas" label="Lunas" />
                    )}
                    {inv.status === "BELUM_LUNAS" && (
                      <StatusBadge variant="jatuh_tempo" label="Belum Lunas" />
                    )}
                    {inv.status === "JATUH_TEMPO" && (
                      <StatusBadge variant="terlambat" label="Jatuh Tempo" />
                    )}
                  </td>
                  <td className="py-3 px-4 text-[13px]" style={{ color: "var(--text-muted)" }}>
                    {inv.receipt
                      ? `${formatDateID(inv.receipt.tanggalBayar)} (${inv.receipt.metode})`
                      : `Jatuh tempo ${formatDateID(inv.jatuhTempo)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {filteredInvoices.map((inv) => (
            <div key={inv.id} className="kosly-surface p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[15px] font-bold">
                    Kamar {inv.nomorKamar} · {inv.namaPenghuni}
                  </p>
                  <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {inv.invoiceNumber} · {formatPeriodLabel(inv.periode)} · {BILLING_CYCLE_LABELS[inv.siklusSewa]}
                  </p>
                  <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                    Jatuh tempo {formatDateID(inv.jatuhTempo)}
                  </p>
                  {inv.receipt && (
                    <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                      Dibayar {formatDateID(inv.receipt.tanggalBayar)} · {inv.receipt.metode} · Kwitansi {inv.receipt.receiptNumber}
                    </p>
                  )}
                  {inv.biayaTambahan > 0 && inv.biayaTambahanLabel && (
                    <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                      {inv.biayaTambahanLabel}
                    </p>
                  )}
                  <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {inv.noWa}
                  </p>
                </div>
                {inv.status === "LUNAS" && (
                  <StatusBadge variant="lunas" label="Lunas" />
                )}
                {inv.status === "BELUM_LUNAS" && (
                  <StatusBadge variant="jatuh_tempo" label="Belum Lunas" />
                )}
                {inv.status === "JATUH_TEMPO" && (
                  <StatusBadge variant="terlambat" label="Jatuh Tempo" />
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t text-[14px] tabular-nums" style={{ borderColor: "var(--border-color)" }}>
                <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  Sewa {formatRupiah(inv.hargaSewaDasar)}
                  {inv.biayaTambahan > 0 ? ` + ${formatRupiah(inv.biayaTambahan)}` : ""}
                  {inv.diskon > 0 ? ` - ${formatRupiah(inv.diskon)}` : ""}
                  {inv.denda > 0 ? ` + Denda ${formatRupiah(inv.denda)} (${inv.hariTerlambat}h)` : ""}
                </span>
                <span className="font-extrabold">{formatRupiah(inv.totalTagihan)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>
    </div>
  );
}
