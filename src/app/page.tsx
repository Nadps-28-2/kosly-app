"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useKosly } from "@/context/KoslyContext";
import {
  buildWhatsAppUrl,
  diffCalendarDays,
  formatDateID,
  formatPeriodLabel,
  formatRupiah,
  getCurrentWIBPeriod,
  getWIBToday,
  renderManagedBillingWaMessage,
} from "@/lib/format";
import { InvoiceView, ManagedInvoiceView } from "@/types/kosly";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { IncomeLineChart } from "@/components/dashboard/IncomeLineChart";
import { OccupancyPanel } from "@/components/dashboard/OccupancyPanel";
import { SearchInput } from "@/components/SearchInput";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  DoorIcon,
  ExternalLinkIcon,
  PlusIcon,
  RefreshIcon,
  WalletIcon,
  WhatsAppIcon,
} from "@/components/Icons";
import { DigitalReceiptModal } from "@/components/modals/DigitalReceiptModal";
import { ManagedPayConfirmModal } from "@/components/modals/ManagedInvoiceModals";
import { deriveRoomStatuses } from "@/lib/room-status";
import { InteractiveWalkthrough } from "@/components/InteractiveWalkthrough";

type DueFilter = "semua" | "terlambat" | "mendekati";
type QueueSort = "mendesak" | "nominal" | "kamar";

export default function DashboardPage() {
  const router = useRouter();

  const koslyContext = useKosly() || {
    account: { id: "default", namaPemilik: "", noWa: "" },
    property: { namaKos: "", alamat: "", aturanDenda: { aktif: false, jenis: "tetap", nilai: 0, hariMulai: 1 }, templateWa: "" },
    rooms: [],
    tenants: [],
    maintenanceNotes: [],
    invoiceViews: [],
    managedInvoiceViews: [],
    isDataLoading: false,
    dataLoadError: null,
    onboarding: { isiNamaKos: true, tambahKamar: true, tambahPenghuni: true, lihatTagihanPertama: true, dismissed: true },
    isReadOnly: false,
    dismissOnboarding: () => {},
    completeOnboardingTagihan: () => {},
  };

  const {
    account,
    property,
    isDataLoading,
    dataLoadError,
    rooms: sourceRooms,
    tenants,
    maintenanceNotes,
    invoiceViews,
    managedInvoiceViews,
    onboarding,
    isReadOnly,
    dismissOnboarding,
    completeOnboardingTagihan,
  } = koslyContext;
  const rooms = useMemo(
    () => deriveRoomStatuses(sourceRooms, tenants, maintenanceNotes),
    [sourceRooms, tenants, maintenanceNotes]
  );

  const [dueFilter, setDueFilter] = useState<DueFilter>("semua");
  const [queueSort, setQueueSort] = useState<QueueSort>("mendesak");
  const [queueQuery, setQueueQuery] = useState("");
  const [waInvoice, setWaInvoice] = useState<InvoiceView | null>(null);
  const [payInvoice, setPayInvoice] = useState<InvoiceView | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<InvoiceView | null>(null);
  const [detailManagedInvoice, setDetailManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [walkthroughStartIndex, setWalkthroughStartIndex] = useState(0);

  const currentPeriod = getCurrentWIBPeriod();

  const [payingManagedInvoice, setPayingManagedInvoice] = useState<ManagedInvoiceView | null>(null);
  const [receiptManagedInvoice, setReceiptManagedInvoice] = useState<ManagedInvoiceView | null>(null);

  const decManagedInvoices = useMemo(
    () => (managedInvoiceViews || []).filter((inv) => inv.periode === currentPeriod),
    [managedInvoiceViews, currentPeriod]
  );

  const decInvoices = useMemo(
    () =>
      decManagedInvoices.map((inv) => {
        let status: "lunas" | "belum_bayar" | "terlambat" = "belum_bayar";
        if (inv.status === "LUNAS") status = "lunas";
        else if (inv.status === "JATUH_TEMPO") status = "terlambat";
        else status = "belum_bayar";

        const diffDays = diffCalendarDays(getWIBToday(), inv.jatuhTempo);
        const hariTerlambat = diffDays > 0 ? diffDays : 0;
        const hariMenujuJatuhTempo = diffDays < 0 ? Math.abs(diffDays) : 0;

        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          tenantId: inv.tenantId,
          roomId: inv.roomId,
          periode: inv.periode,
          siklusSewa: inv.siklusSewa,
          nominalSewa: inv.totalTagihan,
          denda: 0,
          totalTagihan: inv.totalTagihan,
          jatuhTempo: inv.jatuhTempo,
          status,
          namaPenghuni: inv.namaPenghuni,
          noWa: inv.noWa,
          nomorKamar: inv.nomorKamar,
          hargaKamarAsli: inv.totalTagihan,
          hariTerlambat,
          hariMenujuJatuhTempo,
        };
      }),
    [decManagedInvoices]
  );

  const summary = useMemo(() => {
    const mPaid = decManagedInvoices.filter((inv) => inv.status === "LUNAS");
    const mUnpaid = decManagedInvoices.filter((inv) => inv.status === "BELUM_LUNAS");
    const mOverdue = decManagedInvoices.filter((inv) => inv.status === "JATUH_TEMPO");

    const pemasukanBulanIni = mPaid.reduce((sum, inv) => sum + inv.totalTagihan, 0);
    const totalBelumBayar = mUnpaid.reduce((sum, inv) => sum + inv.totalTagihan, 0);
    const totalTerlambat = mOverdue.reduce((sum, inv) => sum + inv.totalTagihan, 0);
    const totalDendaAktif = mOverdue.reduce((sum, inv) => sum + (inv.denda ?? 0), 0);
    const totalTarget = decManagedInvoices.reduce((sum, inv) => sum + inv.totalTagihan, 0);
    const collectionPct =
      totalTarget > 0 ? Math.round((pemasukanBulanIni / totalTarget) * 100) : 0;

    const managedDue2 = mUnpaid.filter((inv) => {
      const diffDays = diffCalendarDays(getWIBToday(), inv.jatuhTempo);
      return diffDays < 0 && Math.abs(diffDays) <= 2;
    }).length;

    const occupiedRooms = rooms.filter((r) => r.status === "terisi").length;
    const emptyRooms = rooms.filter((r) => r.status === "kosong").length;
    const maintenanceRooms = rooms.filter(
      (r) => r.status === "perawatan"
    ).length;
    const occupancyPct =
      rooms.length > 0 ? Math.round((occupiedRooms / rooms.length) * 100) : 0;

    return {
      totalInvoices: decManagedInvoices.length,
      paidCount: mPaid.length,
      pemasukanBulanIni,
      totalTarget,
      collectionPct,
      unpaidCount: mUnpaid.length,
      totalBelumBayar,
      dueWithin2Days: managedDue2,
      overdueCount: mOverdue.length,
      totalTerlambat,
      totalDendaAktif,
      occupiedRooms,
      emptyRooms,
      maintenanceRooms,
      occupancyPct,
      mUnpaid,
      mOverdue,
      mPaid,
    };
  }, [decManagedInvoices, rooms]);

  useEffect(() => {
    async function checkAdmin() {
      try {
        const res = await fetch("/api/auth/session-role");
        const json = await res.json();
        if (json.success && json.user?.isAdmin) {
          router.replace("/admin");
        }
      } catch (error) {
        console.error("Failed to check dashboard account role:", error);
      }
    }
    checkAdmin();
  }, [router]);

  type CollectibleItem = {
    id: string;
    nomorKamar: string;
    namaPenghuni: string;
    noWa: string;
    jatuhTempo: string;
    totalTagihan: number;
    isOverdue: boolean;
    daysLate: number;
    daysUntilDue: number;
    nominalSewa: number;
    denda: number;
    managedInvoice?: ManagedInvoiceView;
  };

  const collectibleList = useMemo((): CollectibleItem[] => {
    const query = queueQuery.trim().toLowerCase();

    return [...summary.mUnpaid, ...summary.mOverdue]
      .filter((inv) => {
        if (dueFilter === "terlambat" && inv.status !== "JATUH_TEMPO") return false;
        if (dueFilter === "mendekati" && inv.status !== "BELUM_LUNAS") return false;
        if (query)
          return (
            inv.namaPenghuni.toLowerCase().includes(query) ||
            inv.nomorKamar.toLowerCase().includes(query)
          );
        return true;
      })
      .map((inv) => {
        const diffDays = diffCalendarDays(getWIBToday(), inv.jatuhTempo);
        const isOverdue = inv.status === "JATUH_TEMPO";
        return {
          id: inv.id,
          nomorKamar: inv.nomorKamar,
          namaPenghuni: inv.namaPenghuni,
          noWa: inv.noWa,
          jatuhTempo: inv.jatuhTempo,
          totalTagihan: inv.totalTagihan,
          isOverdue,
          daysLate: inv.hariTerlambat,
          daysUntilDue: isOverdue ? 0 : (diffDays < 0 ? Math.abs(diffDays) : 0),
          nominalSewa: inv.hargaSewaDasar,
          denda: inv.denda ?? 0,
          managedInvoice: inv,
        };
      })
      .sort((a, b) => {
        if (queueSort === "nominal") return b.totalTagihan - a.totalTagihan;
        if (queueSort === "kamar") return a.nomorKamar.localeCompare(b.nomorKamar);
        if (a.isOverdue && !b.isOverdue) return -1;
        if (!a.isOverdue && b.isOverdue) return 1;
        return a.jatuhTempo.localeCompare(b.jatuhTempo);
      });
  }, [summary, dueFilter, queueSort, queueQuery]);

  type RecentPaymentItem = {
    id: string;
    nomorKamar: string;
    namaPenghuni: string;
    totalTagihan: number;
    tanggalBayar: string;
    metode: string;
    hasBukti: boolean;
    managedInvoice?: ManagedInvoiceView;
  };

  const recentPayments = useMemo((): RecentPaymentItem[] => {
    return summary.mPaid
      .filter((inv) => inv.receipt)
      .map((inv) => ({
        id: inv.id,
        nomorKamar: inv.nomorKamar,
        namaPenghuni: inv.namaPenghuni,
        totalTagihan: inv.totalTagihan,
        tanggalBayar: inv.receipt!.tanggalBayar,
        metode: inv.receipt!.metode,
        hasBukti: false,
        managedInvoice: inv,
      }))
      .sort((a, b) => b.tanggalBayar.localeCompare(a.tanggalBayar))
      .slice(0, 5);
  }, [summary.mPaid]);

  const onboardingSteps = [
    {
      key: "kos",
      num: 1,
      title: "Data Kos & Jatuh Tempo Default",
      desc: "Isi nama kos dan atur tanggal jatuh tempo default. Nilai ini akan otomatis mengisi tagihan setiap penghuni baru.",
      guide: "Buka Pengaturan Kos, isi Nama Kos dan pilih Tanggal Jatuh Tempo Default, lalu simpan.",
      done:
        onboarding.isiNamaKos ||
        Boolean(
          property.namaKos &&
            property.namaKos.trim() &&
            property.namaKos !== "Kos Anda" &&
            property.tanggalJatuhTempoDefault
        ),
      href: "/pengaturan",
      cta: "Buka Pengaturan Kos",
    },
    {
      key: "kamar",
      num: 2,
      title: "Tambah 1 Kamar",
      desc: "Daftarkan kamar pertama dengan nomor dan harga sewa. Kamar harus ada sebelum penghuni bisa ditambahkan.",
      guide: "Klik tombol \"+ Tambah Kamar\" di halaman Kamar, isi nomor dan harga sewa, lalu simpan.",
      done: onboarding.tambahKamar || rooms.length > 0,
      href: "/kamar",
      cta: "Tambah Kamar Pertama",
    },
    {
      key: "penghuni",
      num: 3,
      title: "Tambah 1 Penghuni & Tagihan Pertama",
      desc: "Isi data penghuni di kamar kosong. Tagihan bulan ini akan otomatis dibuat menggunakan jatuh tempo default.",
      guide: "Di halaman Kamar, klik kamar kosong lalu pilih \"Tambah Penghuni\". Tagihan pertama akan otomatis terbuat.",
      done: onboarding.tambahPenghuni || invoiceViews.length > 0 || managedInvoiceViews.length > 0,
      href: "/kamar",
      cta: "Tambah Penghuni",
    },
    {
      key: "tagihan",
      num: 4,
      title: "Lihat & Lunasi Tagihan Pertama",
      desc: "Buka halaman Tagihan, lihat tagihan pertama, dan tandai sebagai lunas setelah pembayaran diterima.",
      guide: "Klik \"Lihat Semua Tagihan\" di bawah ini atau buka menu Tagihan, lalu tandai tagihan sebagai lunas.",
      done: onboarding.lihatTagihanPertama,
      href: "/tagihan",
      cta: "Lihat Semua Tagihan",
    },
  ];
  const completedCount = onboardingSteps.filter((s) => s.done).length;
  const allDone = completedCount === onboardingSteps.length;
  // A step is unlocked when all previous steps are done
  const isUnlocked = (idx: number) => idx === 0 || onboardingSteps[idx - 1].done;
  // Active step = first incomplete unlocked step
  const activeIdx = onboardingSteps.findIndex((s, i) => !s.done && isUnlocked(i));

  // Collapsed state persisted per account in localStorage
  const collapsedKey = `kosly_onboarding_collapsed_${account.id}`;
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(collapsedKey) === "1");
    } catch {}
  }, [collapsedKey]);
  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(collapsedKey, next ? "1" : "0");
    } catch {}
  };
  const startWalkthrough = useCallback(() => {
    setCollapsed(false);
    setWalkthroughStartIndex(activeIdx >= 0 ? activeIdx : 0);
    setWalkthroughOpen(true);
  }, [activeIdx]);
  const closeWalkthrough = useCallback(() => setWalkthroughOpen(false), []);

  const hasDashboardData =
    rooms.length > 0 ||
    tenants.length > 0 ||
    managedInvoiceViews.length > 0 ||
    maintenanceNotes.length > 0;

  if (dataLoadError && !hasDashboardData) {
    return (
      <div className="kosly-surface p-6 text-center space-y-3" role="alert">
        <p className="font-bold">Data dashboard gagal dimuat</p>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>{dataLoadError}</p>
        <button type="button" className="kosly-btn-primary" onClick={() => window.location.reload()}>
          Muat Ulang
        </button>
      </div>
    );
  }

  if (isDataLoading && !hasDashboardData) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Memuat ringkasan kos">
        <div className="kosly-surface p-6 space-y-3">
          <div className="h-7 w-48 animate-pulse rounded bg-[var(--bg-card)]" />
          <div className="h-4 w-64 animate-pulse rounded bg-[var(--bg-card)]" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="kosly-surface h-36 animate-pulse" />
          ))}
        </div>
        <div className="kosly-surface h-64 animate-pulse" />
        <p className="sr-only">Memuat data dashboard...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {walkthroughOpen && !onboarding.dismissed && (
        <InteractiveWalkthrough
          open={walkthroughOpen}
          startIndex={walkthroughStartIndex}
          onClose={closeWalkthrough}
          steps={onboardingSteps.map((step) => ({
            key: step.key,
            title: step.title,
            description: step.guide,
          }))}
        />
      )}

      {/* Page Header: 1 primary CTA per screen per PRD Section 16 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
              Ringkasan Kos
            </h1>
            <span
              className="px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold border tabular-nums"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-color)",
                color: "var(--brand-secondary)",
              }}
            >
              {formatPeriodLabel(currentPeriod)}
            </span>
          </div>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            {property.namaKos} · {property.alamat}
          </p>
        </div>

        <Link
          href="/tagihan"
          onClick={completeOnboardingTagihan}
          className="kosly-btn-primary no-underline w-full sm:w-auto"
        >
          <span>Lihat Semua Tagihan</span>
          <ArrowRightIcon className="w-4 h-4" />
        </Link>
      </div>

      {/* Account Lifecycle Banner (PRD Section 4) */}
      <AccountStatusBanner />

      {/* Onboarding Guide & Sample Data Control (PRD Section 5.2) */}
      {!onboarding.dismissed && (
        <section
          className="kosly-surface p-5 space-y-4"
          aria-labelledby="onboarding-heading"
        >
          {/* Header row */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 id="onboarding-heading" className="text-[18px] font-bold">
                  Panduan Memulai Kosly
                </h2>
                <span
                  className="text-[12px] font-bold px-2.5 py-0.5 rounded-[8px] tabular-nums"
                  style={{
                    backgroundColor: allDone ? "var(--status-lunas-bg)" : "var(--brand-soft)",
                    color: allDone ? "var(--status-lunas-text)" : "var(--brand-secondary)",
                  }}
                >
                  {completedCount}/{onboardingSteps.length} selesai
                </span>
              </div>
              {!collapsed && (
                <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
                  {allDone
                    ? "Semua langkah selesai — kos Anda siap dikelola sepenuhnya! 🎉"
                    : "Ikuti 4 langkah berikut secara berurutan untuk mulai mengelola kos Anda."}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={startWalkthrough}
                className="kosly-btn-outline-sm min-h-[40px]"
              >
                Panduan interaktif
              </button>
              <button
                type="button"
                onClick={toggleCollapsed}
                className="kosly-btn-outline-sm"
              >
                {collapsed ? "Tampilkan" : "Ciutkan"}
              </button>
              <button
                type="button"
                onClick={dismissOnboarding}
                className="kosly-btn-outline-sm"
              >
                Tutup panduan
              </button>
            </div>
          </div>

          {/* Active step contextual guide banner */}
          {!collapsed && !allDone && activeIdx >= 0 && (
            <div
              className="rounded-[12px] p-4 flex flex-col sm:flex-row sm:items-center gap-3"
              style={{
                backgroundColor: "var(--brand-soft)",
                border: "1.5px solid var(--brand-secondary)",
              }}
            >
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold" style={{ color: "var(--brand-secondary)" }}>
                  Langkah {onboardingSteps[activeIdx].num} aktif — {onboardingSteps[activeIdx].title}
                </p>
                <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {onboardingSteps[activeIdx].guide}
                </p>
              </div>
              <Link
                href={onboardingSteps[activeIdx].href}
                onClick={onboardingSteps[activeIdx].key === "tagihan" ? completeOnboardingTagihan : undefined}
                className="kosly-btn-primary no-underline shrink-0 text-[13px]"
              >
                <span>Mulai / Lanjutkan Langkah Ini</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* All-done celebration banner */}
          {!collapsed && allDone && (
            <div
              className="rounded-[12px] p-4 flex items-center gap-3"
              style={{
                backgroundColor: "var(--status-lunas-bg)",
                border: "1.5px solid var(--status-lunas-border)",
              }}
            >
              <span className="shrink-0" style={{ color: "var(--status-lunas-text)" }}>
                <CheckCircleIcon className="w-5 h-5" />
              </span>
              <p className="text-[14px] font-semibold" style={{ color: "var(--status-lunas-text)" }}>
                Selamat! Semua langkah setup telah selesai. Kos Anda siap dikelola penuh.
              </p>
            </div>
          )}

          {/* Step cards */}
          {!collapsed && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {onboardingSteps.map((step, idx) => {
                const unlocked = isUnlocked(idx);
                const isActive = idx === activeIdx;
                return (
                  <div
                    key={step.key}
                    data-walkthrough-target={step.key}
                    className="kosly-card p-4 flex flex-col gap-3"
                    style={{
                      opacity: unlocked ? 1 : 0.5,
                      borderColor: step.done
                        ? "var(--status-lunas-border)"
                        : isActive
                          ? "var(--brand-secondary)"
                          : "var(--border-color)",
                      boxShadow: isActive ? "0 0 0 2px var(--brand-soft)" : undefined,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-extrabold shrink-0"
                        style={{
                          backgroundColor: step.done
                            ? "var(--status-lunas-bg)"
                            : isActive
                              ? "var(--brand-secondary)"
                              : "var(--bg-surface)",
                          color: step.done
                            ? "var(--status-lunas-text)"
                            : isActive
                              ? "#FFFFFF"
                              : "var(--text-muted)",
                          border: "1.5px solid var(--border-color)",
                        }}
                      >
                        {step.done ? "✓" : step.num}
                      </span>
                      <span
                        className="text-[14px] font-bold"
                        style={{ color: step.done ? "var(--text-muted)" : "var(--text-primary)" }}
                      >
                        {step.title}
                      </span>
                    </div>

                    <p className="text-[13px] leading-relaxed flex-1" style={{ color: "var(--text-muted)" }}>
                      {step.desc}
                    </p>

                    {!step.done && unlocked && (
                      <Link
                        href={step.href}
                        onClick={step.key === "tagihan" ? completeOnboardingTagihan : undefined}
                        className="kosly-btn-primary no-underline text-[13px] justify-center"
                      >
                        <span>{step.cta}</span>
                        <ArrowRightIcon className="w-3.5 h-3.5" />
                      </Link>
                    )}
                    {step.done && (
                      <span
                        className="text-[12px] font-semibold px-3 py-1.5 rounded-[8px] text-center"
                        style={{ backgroundColor: "var(--status-lunas-bg)", color: "var(--status-lunas-text)" }}
                      >
                        ✓ Selesai
                      </span>
                    )}
                    {!step.done && !unlocked && (
                      <span
                        className="text-[12px] font-semibold px-3 py-1.5 rounded-[8px] text-center"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-muted)",
                          border: "1px solid var(--border-color)",
                        }}
                      >
                        Selesaikan langkah {step.num - 1} dulu
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4 Layered KPI Summary Cards with Icon Badges & Progress Indicators */}
      <section aria-label="Ringkasan bulan ini">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Pemasukan bulan ini */}
          <div className="kosly-surface p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="kosly-icon-badge">
                <WalletIcon className="w-5 h-5" />
              </div>
              <span
                className="px-2 py-0.5 rounded-[8px] text-[12px] font-bold tabular-nums"
                style={{
                  backgroundColor: "var(--status-lunas-bg)",
                  color: "var(--status-lunas-text)",
                }}
              >
                {summary.collectionPct}% terkumpul
              </span>
            </div>

            <div>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Pemasukan bulan ini
              </span>
              <p className="text-[24px] font-extrabold leading-tight tabular-nums mt-0.5">
                {formatRupiah(summary.pemasukanBulanIni)}
              </p>
            </div>

            <div className="space-y-1.5">
              <div
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--bg-card)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${summary.collectionPct}%`,
                    backgroundColor: "var(--brand-secondary)",
                  }}
                />
              </div>
              <p className="text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {summary.paidCount} dari {summary.totalInvoices} tagihan lunas
              </p>
            </div>
          </div>

          {/* Tagihan belum bayar */}
          <div className="kosly-surface p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div
                className="kosly-icon-badge"
                style={{
                  backgroundColor: "var(--status-jatuh-tempo-bg)",
                  color: "var(--status-jatuh-tempo-text)",
                  borderColor: "var(--status-jatuh-tempo-border)",
                }}
              >
                <ClockIcon className="w-5 h-5" />
              </div>
              <span
                className="px-2 py-0.5 rounded-[8px] text-[12px] font-bold tabular-nums"
                style={{
                  backgroundColor: "var(--status-jatuh-tempo-bg)",
                  color: "var(--status-jatuh-tempo-text)",
                }}
              >
                {summary.dueWithin2Days} segera jatuh tempo
              </span>
            </div>

            <div>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Belum bayar
              </span>
              <p className="text-[24px] font-extrabold leading-tight tabular-nums mt-0.5">
                {summary.unpaidCount} tagihan
              </p>
            </div>

            <p className="text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>
              Menunggu pembayaran {formatRupiah(summary.totalBelumBayar)}
            </p>
          </div>

          {/* Tagihan terlambat */}
          <div className="kosly-surface p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div
                className="kosly-icon-badge"
                style={{
                  backgroundColor:
                    summary.overdueCount > 0
                      ? "var(--status-terlambat-bg)"
                      : "var(--status-lunas-bg)",
                  color:
                    summary.overdueCount > 0
                      ? "var(--status-terlambat-text)"
                      : "var(--status-lunas-text)",
                  borderColor:
                    summary.overdueCount > 0
                      ? "var(--status-terlambat-border)"
                      : "var(--status-lunas-border)",
                }}
              >
                <AlertTriangleIcon className="w-5 h-5" />
              </div>
              {summary.overdueCount > 0 ? (
                <StatusBadge variant="terlambat" label="Perlu tindakan" />
              ) : (
                <StatusBadge variant="lunas" label="Aman" />
              )}
            </div>

            <div>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Terlambat bayar
              </span>
              <p
                className="text-[24px] font-extrabold leading-tight tabular-nums mt-0.5"
                style={{
                  color:
                    summary.overdueCount > 0
                      ? "var(--status-terlambat-text)"
                      : "var(--text-primary)",
                }}
              >
                {summary.overdueCount} tagihan
              </p>
            </div>

            <p className="text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>
              {summary.overdueCount > 0
                ? `${formatRupiah(summary.totalTerlambat)} (denda ${formatRupiah(
                    summary.totalDendaAktif
                  )})`
                : "Tidak ada keterlambatan bulan ini"}
            </p>
          </div>

          {/* Kamar terisi dan kosong */}
          <div className="kosly-surface p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="kosly-icon-badge">
                <DoorIcon className="w-5 h-5" />
              </div>
              <span
                className="px-2 py-0.5 rounded-[8px] text-[12px] font-bold tabular-nums"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand-secondary)",
                }}
              >
                {summary.occupancyPct}% terisi
              </span>
            </div>

            <div>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Kamar terisi & kosong
              </span>
              <p className="text-[24px] font-extrabold leading-tight tabular-nums mt-0.5">
                {summary.occupiedRooms} terisi · {summary.emptyRooms} kosong
              </p>
            </div>

            <div className="space-y-1.5">
              <div
                className="h-1.5 w-full rounded-full overflow-hidden flex"
                style={{ backgroundColor: "var(--bg-card)" }}
              >
                <div
                  style={{
                    width: `${
                      rooms.length > 0
                        ? (summary.occupiedRooms / rooms.length) * 100
                        : 0
                    }%`,
                    backgroundColor: "var(--brand-secondary)",
                  }}
                />
                <div
                  style={{
                    width: `${
                      rooms.length > 0
                        ? (summary.emptyRooms / rooms.length) * 100
                        : 0
                    }%`,
                    backgroundColor: "#A39E93",
                  }}
                />
                <div
                  style={{
                    width: `${
                      rooms.length > 0
                        ? (summary.maintenanceRooms / rooms.length) * 100
                        : 0
                    }%`,
                    backgroundColor: "#4B89C8",
                  }}
                />
              </div>
              <p className="text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {rooms.length} dari batas 40 kamar
                {summary.maintenanceRooms > 0
                  ? ` · ${summary.maintenanceRooms} perawatan`
                  : ""}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Line Chart: 6-month Income & Collection Trend */}
      <IncomeLineChart managedInvoiceViews={managedInvoiceViews} />

      {/* Priority Collection List (PRD Section 5.9) */}
      <section className="kosly-card p-5 sm:p-6 space-y-4" aria-labelledby="collect-heading">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 id="collect-heading" className="text-[20px] font-bold leading-snug">
                Daftar Perlu Ditagih
              </h2>
              <span
                className="px-2.5 py-0.5 rounded-[8px] text-[12px] font-bold tabular-nums"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-muted)",
                }}
              >
                {summary.overdueCount + summary.unpaidCount} menunggu
              </span>
            </div>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Penghuni yang sudah melewati atau mendekati tanggal jatuh tempo bulan ini.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filter daftar penagihan">
              {(
                [
                  {
                    key: "semua",
                    label: `Semua (${summary.overdueCount + summary.unpaidCount})`,
                  },
                  {
                    key: "terlambat",
                    label: `Terlambat (${summary.overdueCount})`,
                  },
                  {
                    key: "mendekati",
                    label: `Jatuh tempo (${summary.unpaidCount})`,
                  },
                ] as const
              ).map((tab) => {
                const active = dueFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDueFilter(tab.key)}
                    className="min-h-[44px] px-3 rounded-[10px] border text-[13px] font-semibold cursor-pointer tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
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
          </div>
        </div>

        {/* Search + Sort Bar (Proportional 12-col grid, uniform 44px height) */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8">
            <SearchInput
              value={queueQuery}
              onChange={setQueueQuery}
              placeholder="Cari nama penghuni atau nomor kamar..."
              ariaLabel="Cari penghuni perlu ditagih"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              value={queueSort}
              onChange={(e) => setQueueSort(e.target.value as QueueSort)}
              aria-label="Urutkan daftar penagihan"
              className="kosly-input font-semibold"
            >
              <option value="mendesak">Urutkan: Paling mendesak</option>
              <option value="nominal">Urutkan: Nominal terbesar</option>
              <option value="kamar">Urutkan: Nomor kamar</option>
            </select>
          </div>
        </div>

        {collectibleList.length === 0 ? (
          <div className="kosly-surface p-8 text-center space-y-3">
            <CheckCircleIcon className="w-7 h-7 mx-auto text-emerald-600" />
            <p className="text-[16px] font-bold">
              {rooms.length === 0 ? "Belum ada kamar & penghuni" : "Tidak ada tagihan belum bayar"}
            </p>
            <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              {rooms.length === 0
                ? "Mulai kelola kos Anda dengan menambahkan kamar pertama dan mendaftarkan penghuni."
                : "Semua tagihan sewa pada periode ini sudah lunas atau belum ada tagihan aktif."}
            </p>
            <div className="pt-2 flex justify-center gap-3 flex-wrap">
              {rooms.length === 0 ? (
                <Link href="/kamar" className="kosly-btn-primary no-underline">
                  <PlusIcon className="w-4 h-4" />
                  <span>Tambah Kamar Pertama</span>
                </Link>
              ) : (
                <Link href="/tagihan" className="kosly-btn-primary no-underline">
                  <span>Kelola Tagihan</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {collectibleList.map((item) => {
              const dueLabel = item.isOverdue
                ? `Terlambat ${item.daysLate} hari`
                : item.daysUntilDue === 0
                  ? "Jatuh tempo hari ini"
                  : item.daysUntilDue === 1
                    ? "Jatuh tempo besok"
                    : `Jatuh tempo ${item.daysUntilDue} hari lagi`;

              return (
                <div
                  key={item.id}
                  className="kosly-interactive-surface p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative overflow-hidden"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{
                      backgroundColor: item.isOverdue
                        ? "var(--status-terlambat-text)"
                        : "var(--status-jatuh-tempo-text)",
                    }}
                    aria-hidden="true"
                  />

                  <div className="space-y-1.5 min-w-0 pl-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className="px-2.5 py-0.5 rounded-[8px] text-[13px] font-bold tabular-nums border"
                        style={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-color)",
                        }}
                      >
                        Kamar {item.nomorKamar}
                      </span>
                      <span className="text-[16px] font-bold truncate">
                        {item.namaPenghuni}
                      </span>
                      <StatusBadge
                        variant={item.isOverdue ? "terlambat" : "jatuh_tempo"}
                        label={dueLabel}
                      />
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>Jatuh tempo {formatDateID(item.jatuhTempo)}</span>
                      <span>WA: {item.noWa}</span>
                      {item.denda > 0 && (
                        <span style={{ color: "var(--status-terlambat-text)" }}>
                          Sewa {formatRupiah(item.nominalSewa)} + Denda{" "}
                          {formatRupiah(item.denda)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex flex-col sm:flex-row sm:items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 pl-2 md:pl-0 border-t md:border-t-0"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    <div className="sm:text-right">
                      <span className="block text-[12px]" style={{ color: "var(--text-muted)" }}>
                        Total tagihan
                      </span>
                      <span className="text-[18px] font-extrabold tabular-nums">
                        {formatRupiah(item.totalTagihan)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {item.managedInvoice ? (
                        <>
                          <a
                            href={buildWhatsAppUrl(item.noWa, renderManagedBillingWaMessage(item.managedInvoice))}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="kosly-btn-outline-sm no-underline flex-1 sm:flex-none items-center"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            <span>Tagih via WhatsApp</span>
                            <ExternalLinkIcon className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setPayingManagedInvoice(item.managedInvoice!)}
                            className="kosly-btn-outline-sm flex-1 sm:flex-none"
                          >
                            <CheckCircleIcon className="w-4 h-4" />
                            <span>Tandai lunas</span>
                          </button>
                        </>
                      ) : (
                        <Link
                          href="/tagihan"
                          className="kosly-btn-outline-sm no-underline flex-1 sm:flex-none justify-center"
                        >
                          <span>Buka di Tagihan</span>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Secondary Row: Interactive Room Occupancy & Recent Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <OccupancyPanel
            rooms={rooms}
            decInvoices={decInvoices}
            isReadOnly={isReadOnly}
            onRemindWhatsApp={(inv) => {
              const managed = decManagedInvoices.find((m) => m.id === inv.id);
              if (managed) {
                window.open(buildWhatsAppUrl(managed.noWa, renderManagedBillingWaMessage(managed)), "_blank");
              }
            }}
            onMarkPaid={(inv) => {
              const managed = decManagedInvoices.find((m) => m.id === inv.id);
              if (managed) {
                setPayingManagedInvoice(managed);
              }
            }}
          />
        </div>

        {/* Recent Payments */}
        <section
          className="lg:col-span-5 kosly-card p-5 space-y-4"
          aria-labelledby="recent-payments-heading"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="kosly-icon-badge mt-0.5">
                <CheckCircleIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 id="recent-payments-heading" className="text-[20px] font-bold leading-snug">
                  Pembayaran Terbaru
                </h2>
                <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Klik baris untuk melihat rincian & bukti bayar.
                </p>
              </div>
            </div>
            <Link
              href="/tagihan"
              onClick={completeOnboardingTagihan}
              className="text-[13px] font-semibold no-underline shrink-0 pt-1"
              style={{ color: "var(--brand-secondary)" }}
            >
              Lihat semua
            </Link>
          </div>

          {recentPayments.length === 0 ? (
            <div className="kosly-surface p-6 text-center text-[14px]" style={{ color: "var(--text-muted)" }}>
              Belum ada pembayaran tercatat bulan ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentPayments.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    if (inv.managedInvoice) setReceiptManagedInvoice(inv.managedInvoice);
                  }}
                  className="kosly-interactive-surface w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2 py-0.5 rounded-[6px] text-[11px] font-bold border tabular-nums"
                        style={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-color)",
                        }}
                      >
                        {inv.nomorKamar}
                      </span>
                      <p className="text-[14px] font-bold truncate">
                        {inv.namaPenghuni}
                      </p>
                    </div>
                    <p className="text-[13px] mt-1 tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {inv.metode} · {formatDateID(inv.tanggalBayar)}
                      {inv.hasBukti ? " · Bukti terlampir" : ""}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="text-[15px] font-extrabold tabular-nums">
                      {formatRupiah(inv.totalTagihan)}
                    </p>
                    <StatusBadge variant="lunas" label="Lunas" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      <ManagedPayConfirmModal
        invoice={payingManagedInvoice}
        onClose={() => setPayingManagedInvoice(null)}
      />
      <DigitalReceiptModal
        invoice={receiptManagedInvoice}
        onClose={() => setReceiptManagedInvoice(null)}
      />
    </div>
  );
}
