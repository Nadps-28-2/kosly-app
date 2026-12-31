"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useKosly } from "@/context/KoslyContext";
import { AVAILABLE_PERIODS } from "@/data/mockKosly";
import {
  BILLING_CYCLE_LABELS,
  buildWhatsAppUrl,
  formatDateID,
  formatPeriodLabel,
  formatRupiah,
  getCurrentWIBPeriod,
  renderManagedBillingWaMessage,
  renderManagedReceiptWaMessage,
} from "@/lib/format";
import { BillingInvoiceStatus, ManagedInvoiceView } from "@/types/kosly";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { SearchInput } from "@/components/SearchInput";
import { PageSkeleton } from "@/components/Skeleton";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  ExternalLinkIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshIcon,
  TrashIcon,
  WhatsAppIcon,
  XIcon,
} from "@/components/Icons";
import { WhatsAppTemplateModal } from "@/components/modals/WhatsAppTemplateModal";
import { DigitalReceiptModal } from "@/components/modals/DigitalReceiptModal";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import {
  BulkGenerateInvoiceModal,
  CreateManagedInvoiceModal,
  EditManagedInvoiceModal,
  ManagedPayConfirmModal,
} from "@/components/modals/ManagedInvoiceModals";

type ManagedStatusFilter = "SEMUA" | BillingInvoiceStatus;

export default function TagihanPage() {
  const {
    property,
    managedInvoiceViews,
    tenants,
    isReadOnly,
    isDataLoading,
    completeOnboardingTagihan,
    deleteManagedInvoice,
    showToast,
  } = useKosly();

  const currentPeriod = getCurrentWIBPeriod();
  const [managedPeriod, setManagedPeriod] = useState<string>(currentPeriod);
  const [managedStatusFilter, setManagedStatusFilter] = useState<ManagedStatusFilter>("SEMUA");
  const [managedSearchQuery, setManagedSearchQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [quickPickOpen, setQuickPickOpen] = useState(false);
  const [payingManagedInvoice, setPayingManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [receiptManagedInvoice, setReceiptManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [editingManagedInvoice, setEditingManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [deletingManagedInvoice, setDeletingManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [deletingInvoice, setDeletingInvoice] = useState(false);
  const [wibTime, setWibTime] = useState("");

  useEffect(() => {
    const updateClock = () => {
      try {
        const formatter = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        });
        setWibTime(`${formatter.format(new Date())} WIB`);
      } catch {
        const now = new Date();
        setWibTime(`${now.toLocaleTimeString("id-ID", { hour12: false })} WIB`);
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    completeOnboardingTagihan();
  }, [completeOnboardingTagihan]);

  const managedPeriodInvoices = useMemo(() => {
    const base =
      managedPeriod === "SEMUA"
        ? managedInvoiceViews
        : managedInvoiceViews.filter((inv) => inv.periode === managedPeriod);

    return [...base].sort((a, b) => {
      const order: Record<BillingInvoiceStatus, number> = {
        JATUH_TEMPO: 0,
        BELUM_LUNAS: 1,
        LUNAS: 2,
      };
      if (order[a.status] !== order[b.status]) {
        return order[a.status] - order[b.status];
      }
      return a.nomorKamar.localeCompare(b.nomorKamar);
    });
  }, [managedInvoiceViews, managedPeriod]);

  const managedSummary = useMemo(() => {
    const paid = managedPeriodInvoices.filter((i) => i.status === "LUNAS");
    const unpaid = managedPeriodInvoices.filter((i) => i.status !== "LUNAS");
    const overdue = managedPeriodInvoices.filter((i) => i.status === "JATUH_TEMPO");
    const pending = managedPeriodInvoices.filter((i) => i.status === "BELUM_LUNAS");

    const sum = (list: ManagedInvoiceView[]) =>
      list.reduce((acc, item) => acc + item.totalTagihan, 0);

    return {
      totalCount: managedPeriodInvoices.length,
      totalNominal: sum(managedPeriodInvoices),
      paidCount: paid.length,
      paidNominal: sum(paid),
      unpaidCount: unpaid.length,
      unpaidNominal: sum(unpaid),
      pendingCount: pending.length,
      overdueCount: overdue.length,
      unpaidCandidates: unpaid,
    };
  }, [managedPeriodInvoices]);

  const filteredManagedList = useMemo(() => {
    const query = managedSearchQuery.trim().toLowerCase();
    return managedPeriodInvoices.filter((inv) => {
      if (managedStatusFilter !== "SEMUA" && inv.status !== managedStatusFilter) return false;
      if (!query) return true;
      return (
        inv.namaPenghuni.toLowerCase().includes(query) ||
        inv.nomorKamar.toLowerCase().includes(query) ||
        inv.invoiceNumber.toLowerCase().includes(query)
      );
    });
  }, [managedPeriodInvoices, managedStatusFilter, managedSearchQuery]);

  const renderManagedBadge = (status: BillingInvoiceStatus) => {
    if (status === "LUNAS") {
      return <StatusBadge variant="lunas" label="LUNAS" />;
    }
    if (status === "JATUH_TEMPO") {
      return <StatusBadge variant="terlambat" label="JATUH TEMPO" />;
    }
    return <StatusBadge variant="jatuh_tempo" label="BELUM LUNAS" />;
  };

  if (isDataLoading && managedInvoiceViews.length === 0 && tenants.length === 0) {
    return <PageSkeleton variant="table" />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Tagihan & Kwitansi
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            Manajemen tagihan dan kwitansi digital untuk {property.namaKos} {wibTime ? `· ${wibTime}` : "· Zona waktu WIB"}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setBulkConfirmOpen(true)}
            className="kosly-btn-outline w-full sm:w-auto justify-center"
          >
            <RefreshIcon className="w-4 h-4" />
            <span>Generate Semua Kamar</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly || managedSummary.unpaidCandidates.length === 0}
            onClick={() => {
              if (managedSummary.unpaidCandidates.length === 1) {
                setPayingManagedInvoice(managedSummary.unpaidCandidates[0]);
              } else {
                setQuickPickOpen(true);
              }
            }}
            className="kosly-btn-outline w-full sm:w-auto justify-center"
          >
            <CheckCircleIcon className="w-4 h-4" />
            <span>Catat Pembayaran</span>
          </button>
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="kosly-btn-outline w-full sm:w-auto justify-center"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Atur Template WhatsApp</span>
          </button>
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setCreateOpen(true)}
            data-tour="create-first-invoice"
            className="kosly-btn-primary w-full sm:w-auto justify-center"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Buat Tagihan Baru</span>
          </button>
        </div>
      </div>

      {/* Account Lifecycle Banner */}
      <AccountStatusBanner />

      {/* Summary Cards Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Ringkasan tagihan dan kwitansi">
        <div className="kosly-surface p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="kosly-icon-badge">
              <ReceiptIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              {managedSummary.totalCount} tagihan
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Total Tagihan ({managedPeriod === "SEMUA" ? "Semua Periode" : formatPeriodLabel(managedPeriod)})
            </span>
            <p className="text-[24px] font-extrabold tabular-nums mt-0.5">
              {formatRupiah(managedSummary.totalNominal)}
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
              {managedSummary.paidCount} kwitansi terbit
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Sudah Lunas
            </span>
            <p
              className="text-[24px] font-extrabold tabular-nums mt-0.5"
              style={{ color: "var(--status-lunas-text)" }}
            >
              {formatRupiah(managedSummary.paidNominal)}
            </p>
          </div>
        </div>

        <div className="kosly-surface p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div
              className="kosly-icon-badge"
              style={{
                backgroundColor: "var(--status-terlambat-bg)",
                color: "var(--status-terlambat-text)",
                borderColor: "var(--status-terlambat-border)",
              }}
            >
              <AlertTriangleIcon className="w-4 h-4" />
            </div>
            <span className="text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
              {managedSummary.unpaidCount} tagihan menunggu
            </span>
          </div>
          <div>
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Belum Dibayar
            </span>
            <p
              className="text-[24px] font-extrabold tabular-nums mt-0.5"
              style={{ color: "var(--status-terlambat-text)" }}
            >
              {formatRupiah(managedSummary.unpaidNominal)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar & Unified List */}
      <section className="kosly-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Filter status tagihan">
            {(
              [
                { key: "SEMUA", label: `Semua (${managedSummary.totalCount})` },
                { key: "BELUM_LUNAS", label: `Belum Lunas (${managedSummary.pendingCount})` },
                { key: "JATUH_TEMPO", label: `Jatuh Tempo (${managedSummary.overdueCount})` },
                { key: "LUNAS", label: `Lunas (${managedSummary.paidCount})` },
              ] as const
            ).map((tab) => {
              const active = managedStatusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setManagedStatusFilter(tab.key)}
                  className="min-h-[40px] px-3.5 rounded-[10px] border text-[13px] font-semibold cursor-pointer tabular-nums transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--brand-primary)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--brand-primary)"
                      : "var(--border-color)",
                    color: active ? "#FFFFFF" : "var(--text-muted)",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 w-full lg:w-[440px] shrink-0">
            <div className="sm:col-span-7">
              <SearchInput
                value={managedSearchQuery}
                onChange={setManagedSearchQuery}
                placeholder="Cari nama atau kamar..."
                ariaLabel="Cari nama penghuni atau nomor kamar"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={managedPeriod}
                onChange={(e) => setManagedPeriod(e.target.value)}
                aria-label="Pilih periode tagihan"
                className="kosly-input font-semibold"
              >
                <option value="SEMUA">Semua Periode</option>
                {Array.from(new Set([currentPeriod, ...AVAILABLE_PERIODS])).map((p) => (
                  <option key={p} value={p}>
                    {formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filteredManagedList.length === 0 ? (
          <div className="kosly-surface p-8 text-center space-y-3">
            <ReceiptIcon className="w-7 h-7 mx-auto opacity-70" />
            <p className="text-[16px] font-bold">
              {managedInvoiceViews.length === 0 ? "Belum ada data tagihan" : "Tidak ada tagihan yang cocok dengan filter"}
            </p>
            <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              {managedInvoiceViews.length === 0
                ? "Buat tagihan sewa bulanan untuk penghuni kos Anda agar pembayaran tercatat secara otomatis."
                : "Coba ubah filter status atau kata kunci pencarian Anda."}
            </p>
            {managedInvoiceViews.length === 0 && (
              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setCreateOpen(true)}
                  data-tour="create-first-invoice"
                  className="kosly-btn-primary"
                >
                  <PlusIcon className="w-4 h-4" />
                  <span>Buat Tagihan Pertama</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto kosly-surface rounded-[14px] border overflow-hidden shadow-xs" style={{ borderColor: "var(--border-color)" }}>
              <table className="w-full text-left border-collapse tabular-nums">
                <thead>
                  <tr
                    className="border-b text-[13px] font-bold bg-[var(--bg-subtle)]"
                    style={{
                      borderColor: "var(--border-color)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="py-4 px-4 font-bold">Kamar & Penghuni</th>
                    <th className="py-4 px-4 font-bold">Periode & Siklus</th>
                    <th className="py-4 px-4 font-bold">Rincian Biaya</th>
                    <th className="py-4 px-4 font-bold text-right">Total</th>
                    <th className="py-4 px-4 font-bold">Status</th>
                    <th className="py-4 px-4 font-bold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-color)" }}>
                  {filteredManagedList.map((inv, index) => {
                    const isPaid = inv.status === "LUNAS";
                    const waUrl = buildWhatsAppUrl(
                      inv.noWa,
                      isPaid
                        ? renderManagedReceiptWaMessage(inv)
                        : renderManagedBillingWaMessage(inv)
                    );

                    return (
                      <tr
                        key={inv.id}
                        data-tour={index === 0 ? "first-invoice-row" : undefined}
                        className="transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <td className="py-4 px-4 align-middle">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2.5 py-1 rounded-[8px] text-[12px] font-extrabold border shadow-2xs"
                              style={{
                                backgroundColor: "var(--bg-card)",
                                borderColor: "var(--border-color)",
                              }}
                            >
                              {inv.nomorKamar}
                            </span>
                            <span className="text-[15px] font-extrabold">
                              {inv.namaPenghuni}
                            </span>
                          </div>
                          <p className="text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
                            {inv.invoiceNumber} · {inv.noWa}
                          </p>
                        </td>

                        <td className="py-4 px-4 align-middle text-[13px]">
                          <p className="font-bold">
                            {formatPeriodLabel(inv.periode)}
                          </p>
                          <p style={{ color: "var(--text-muted)" }}>
                            {BILLING_CYCLE_LABELS[inv.siklusSewa]}
                          </p>
                          <p style={{ color: "var(--text-muted)" }}>
                            Jatuh tempo {formatDateID(inv.jatuhTempo)}
                          </p>
                        </td>

                        <td className="py-4 px-4 align-middle text-[13px]">
                          <div className="flex flex-col gap-0.5">
                            <p className="font-semibold">Sewa: {formatRupiah(inv.hargaSewaDasar)}</p>
                            {inv.biayaTambahan > 0 && (
                              <p style={{ color: "var(--text-muted)" }}>
                                + {inv.biayaTambahanLabel || "Tambahan"}:{" "}
                                {formatRupiah(inv.biayaTambahan)}
                              </p>
                            )}
                            {inv.diskon > 0 && (
                              <p className="font-semibold" style={{ color: "var(--status-lunas-text)" }}>
                                - Diskon: {formatRupiah(inv.diskon)}
                              </p>
                            )}
                            {inv.denda > 0 && (
                              <div className="mt-1 p-1.5 rounded-[8px] bg-[var(--status-terlambat-bg)] border border-[var(--status-terlambat-border)] text-[12px]">
                                <p className="font-bold" style={{ color: "var(--status-terlambat-text)" }}>
                                  + Denda: {formatRupiah(inv.denda)} ({inv.hariTerlambat}h)
                                </p>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-middle text-right">
                          <span className="text-[16px] font-extrabold">
                            {formatRupiah(inv.totalTagihan)}
                          </span>
                        </td>

                        <td className="py-4 px-4 align-middle">
                          <div className="space-y-1">
                            {renderManagedBadge(inv.status)}
                            {isPaid && inv.receipt && (
                              <p className="text-[12px] font-semibold" style={{ color: "var(--text-muted)" }}>
                                {inv.receipt.receiptNumber}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-middle">
                          <div className="flex items-center justify-end gap-2 flex-wrap min-w-[120px]">
                            {!isPaid ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() => setPayingManagedInvoice(inv)}
                                  className="kosly-btn-outline-sm min-h-[44px]"
                                >
                                  <CheckCircleIcon className="w-3.5 h-3.5" />
                                  <span className="hidden lg:inline">Catat Pembayaran</span>
                                  <span className="lg:hidden">Bayar</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() => setEditingManagedInvoice(inv)}
                                  className="kosly-btn-outline-sm min-h-[44px]"
                                  aria-label={`Ubah tagihan ${inv.invoiceNumber}`}
                                >
                                  <EditIcon className="w-3.5 h-3.5" />
                                  <span className="hidden lg:inline">Ubah</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() => setDeletingManagedInvoice(inv)}
                                  className="kosly-btn-outline-sm min-h-[44px]"
                                  style={{ color: "var(--status-terlambat-text)" }}
                                  aria-label={`Hapus tagihan ${inv.invoiceNumber}`}
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                  <span className="hidden lg:inline">Hapus</span>
                                </button>
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="kosly-btn-outline-sm no-underline min-h-[44px] px-3"
                                >
                                  <WhatsAppIcon className="w-4 h-4" />
                                </a>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setReceiptManagedInvoice(inv)}
                                  className="kosly-btn-outline-sm min-h-[44px]"
                                >
                                  <PrinterIcon className="w-3.5 h-3.5" />
                                  <span className="hidden lg:inline">Kwitansi</span>
                                </button>
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="kosly-btn-outline-sm no-underline min-h-[44px] px-3"
                                >
                                  <WhatsAppIcon className="w-4 h-4" />
                                </a>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-3">
              {filteredManagedList.map((inv, index) => {
                const isPaid = inv.status === "LUNAS";
                const waUrl = buildWhatsAppUrl(
                  inv.noWa,
                  isPaid
                    ? renderManagedReceiptWaMessage(inv)
                    : renderManagedBillingWaMessage(inv)
                );
                return (
                  <div
                    key={inv.id}
                    data-tour={index === 0 ? "first-invoice-row" : undefined}
                    className="kosly-interactive-surface p-4 pl-5 space-y-3 relative overflow-hidden"
                  >
                    <span
                      className="absolute left-0 top-0 bottom-0 w-1"
                      style={{
                        backgroundColor: isPaid
                          ? "var(--status-lunas-text)"
                          : inv.status === "JATUH_TEMPO"
                            ? "var(--status-terlambat-text)"
                            : "var(--status-jatuh-tempo-text)",
                      }}
                      aria-hidden="true"
                    />

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="px-2 py-0.5 rounded-[8px] text-[12px] font-bold border tabular-nums"
                            style={{
                              backgroundColor: "var(--bg-card)",
                              borderColor: "var(--border-color)",
                            }}
                          >
                            Kamar {inv.nomorKamar}
                          </span>
                          <span className="text-[16px] font-bold">
                            {inv.namaPenghuni}
                          </span>
                        </div>
                        <p className="text-[13px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {formatPeriodLabel(inv.periode)} ·{" "}
                          {BILLING_CYCLE_LABELS[inv.siklusSewa]}
                        </p>
                        <p className="text-[12px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
                          {inv.invoiceNumber} · Jatuh tempo {formatDateID(inv.jatuhTempo)}
                        </p>
                        {inv.receipt && (
                          <p className="text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
                            Dibayar {formatDateID(inv.receipt.tanggalBayar)} · {inv.receipt.metode} · Kwitansi {inv.receipt.receiptNumber}
                          </p>
                        )}
                      </div>
                      {renderManagedBadge(inv.status)}
                    </div>

                    <div
                      className="pt-2.5 border-t flex items-baseline justify-between gap-2 tabular-nums"
                      style={{ borderColor: "var(--border-color)" }}
                    >
                      <div className="text-[13px] space-y-0.5" style={{ color: "var(--text-muted)" }}>
                        <div>
                          <span>Sewa {formatRupiah(inv.hargaSewaDasar)}</span>
                          {inv.biayaTambahan > 0 && (
                            <span> + {formatRupiah(inv.biayaTambahan)}</span>
                          )}
                          {inv.diskon > 0 && (
                            <span> - {formatRupiah(inv.diskon)}</span>
                          )}
                        </div>
                        {inv.denda > 0 && (
                          <p className="font-semibold" style={{ color: "var(--status-terlambat-text)" }}>
                            + Denda ({inv.hariTerlambat} hari): {formatRupiah(inv.denda)}
                          </p>
                        )}
                      </div>
                      <span className="text-[18px] font-extrabold">
                        {formatRupiah(inv.totalTagihan)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {!isPaid ? (
                        <>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setPayingManagedInvoice(inv)}
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2"
                          >
                            <CheckCircleIcon className="w-4 h-4" />
                            <span>Catat Pembayaran</span>
                          </button>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setEditingManagedInvoice(inv)}
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2"
                          >
                            <EditIcon className="w-4 h-4" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setDeletingManagedInvoice(inv)}
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2"
                            style={{ color: "var(--status-terlambat-text)" }}
                          >
                            <TrashIcon className="w-4 h-4" />
                            <span>Hapus</span>
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2 no-underline"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            <span>WA</span>
                          </a>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setReceiptManagedInvoice(inv)}
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2"
                          >
                            <PrinterIcon className="w-4 h-4" />
                            <span>Kwitansi</span>
                          </button>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="kosly-btn-outline-sm min-h-[44px] w-full px-2 no-underline"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            <span>WA</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Quick Pick Modal for Recording Payment */}
      {quickPickOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="quickpick-title"
        >
          <div className="kosly-surface w-full max-w-md rounded-[14px] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="quickpick-title" className="text-[18px] font-bold">
                  Pilih Tagihan untuk Dicatat Pembayaran
                </h2>
                <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
                  Periode {managedPeriod === "SEMUA" ? "Semua Periode" : formatPeriodLabel(managedPeriod)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPickOpen(false)}
                className="p-2 rounded-[10px] border cursor-pointer"
                style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
                aria-label="Tutup jendela"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {managedSummary.unpaidCandidates.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    setQuickPickOpen(false);
                    setPayingManagedInvoice(inv);
                  }}
                  className="kosly-card w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold truncate">
                      Kamar {inv.nomorKamar} · {inv.namaPenghuni}
                    </p>
                    <div className="mt-1">{renderManagedBadge(inv.status)}</div>
                  </div>
                  <span className="text-[16px] font-extrabold tabular-nums shrink-0">
                    {formatRupiah(inv.totalTagihan)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Action Modals */}
      <ConfirmModal
        open={bulkConfirmOpen}
        title="Konfirmasi Generate Semua Kamar"
        message={`Apakah Anda ingin men-generate tagihan untuk semua kamar aktif pada periode ${formatPeriodLabel(managedPeriod)}?`}
        confirmText="Ya, Generate"
        tone="primary"
        onClose={() => setBulkConfirmOpen(false)}
        onConfirm={() => {
          setBulkConfirmOpen(false);
          setBulkOpen(true);
        }}
      />
      <WhatsAppTemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
      />
      <CreateManagedInvoiceModal
        key={createOpen ? "create-open" : "create-closed"}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
      <EditManagedInvoiceModal
        key={editingManagedInvoice?.id ?? "edit-managed-closed"}
        invoice={editingManagedInvoice}
        onClose={() => setEditingManagedInvoice(null)}
      />
      <ConfirmModal
        open={Boolean(deletingManagedInvoice)}
        title="Hapus tagihan belum lunas?"
        message={deletingManagedInvoice
          ? `${deletingManagedInvoice.invoiceNumber} · Kamar ${deletingManagedInvoice.nomorKamar}. Tagihan berstatus lunas tidak dapat dihapus.`
          : ""}
        confirmText="Ya, Hapus Tagihan"
        tone="danger"
        isLoading={deletingInvoice}
        onClose={() => {
          if (!deletingInvoice) setDeletingManagedInvoice(null);
        }}
        onConfirm={async () => {
          if (!deletingManagedInvoice || deletingInvoice) return;
          setDeletingInvoice(true);
          try {
            const result = await deleteManagedInvoice(deletingManagedInvoice.id);
            if (result.ok) {
              setDeletingManagedInvoice(null);
            } else {
              showToast({ title: "Gagal menghapus tagihan", detail: result.error, tone: "warning" });
            }
          } catch (error) {
            showToast({
              title: "Gagal menghapus tagihan",
              detail: error instanceof Error ? error.message : "Terjadi kesalahan saat menghapus tagihan.",
              tone: "warning",
            });
          } finally {
            setDeletingInvoice(false);
          }
        }}
      />
      <BulkGenerateInvoiceModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
      />
      <ManagedPayConfirmModal
        key={payingManagedInvoice?.id ?? "pay-managed-closed"}
        invoice={payingManagedInvoice}
        onClose={() => setPayingManagedInvoice(null)}
        onPaid={() => window.dispatchEvent(new Event("kosly:onboarding-invoice-paid"))}
      />
      <DigitalReceiptModal
        invoice={receiptManagedInvoice}
        onClose={() => setReceiptManagedInvoice(null)}
      />
    </div>
  );
}
