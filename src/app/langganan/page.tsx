"use client";

import React, { useState, useEffect } from "react";
import {
  buildWhatsAppUrl,
  formatDateID,
  formatFullDateID,
  formatRupiah,
} from "@/lib/format";
import { PlanStatus } from "@/types/kosly";
import { useKosly } from "@/context/KoslyContext";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { PageSkeleton } from "@/components/Skeleton";
import {
  CheckCircleIcon,
  WhatsAppIcon,
  WalletIcon,
  XIcon,
} from "@/components/Icons";

const MANUAL_BILLING_ONLY = process.env.NEXT_PUBLIC_MANUAL_BILLING_ONLY === "true";
const BILLING_WHATSAPP = process.env.NEXT_PUBLIC_BILLING_WHATSAPP || "62895377259738";

const PAYMENT_CHANNELS = [
  { id: "QRIS", label: "QRIS (Semua e-wallet & mobile banking)" },
  { id: "BCA Virtual Account", label: "BCA Virtual Account" },
  { id: "Mandiri Virtual Account", label: "Mandiri Virtual Account" },
  { id: "GoPay / ShopeePay", label: "GoPay / ShopeePay" },
];

const SUBSCRIPTION_PLANS = [
  { id: "monthly", name: "Paket Kosly Pro (1 Bulan)", price: 79000, original: 99000, duration: "1 Bulan", savings: "Hemat Rp20.000" },
  { id: "quarterly", name: "Paket Kosly Pro (3 Bulan)", price: 210000, original: 297000, duration: "3 Bulan", savings: "Hemat Rp87.000" },
  {id: "yearly", name: "Paket Kosly Pro (1 Tahun)", price: 750000, original: 948000, duration: "1 Tahun", savings: "Hemat Rp198.000" },
];

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        options: {
          onSuccess?: (result: any) => void;
          onPending?: (result: any) => void;
          onError?: (result: any) => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

export default function LanggananPage() {
  const {
    refreshSubscription,
    account: ctxAccount,
    property,
    subscriptionPayments: ctxPayments,
    showToast,
  } = useKosly();
  // Seed from context so the card renders immediately without a stale flash
  const [account, setAccount] = useState<any>(ctxAccount);
  const [subscriptionPayments, setSubscriptionPayments] = useState<any[]>(ctxPayments);
  const [pendingPayment, setPendingPayment] = useState<{
    orderId: string;
    token: string | null;
    expiresAt: string | null;
    nominal: number;
    periodeDitambah: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapModalOpen, setSnapModalOpen] = useState(false);
  const [manualBillingNoticeOpen, setManualBillingNoticeOpen] = useState(false);
  const [cancelingOrderId, setCancelingOrderId] = useState<string | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<{
    type: "success" | "pending" | "closed" | "failed" | "info";
    message: string;
  } | null>(null);
  const [selectedPlan, setSelectedPlan] = useState("monthly");
  const [pricing, setPricing] = useState({
    monthlyPrice: 79000,
    quarterlyPrice: 210000,
    yearlyPrice: 750000,
  });

  const SUBSCRIPTION_PLANS = [
    { id: "monthly", name: "Paket Kosly Pro (1 Bulan)", price: pricing.monthlyPrice, original: pricing.monthlyPrice + 20000, duration: "1 Bulan", savings: "Hemat Rp20.000" },
    { id: "quarterly", name: "Paket Kosly Pro (3 Bulan)", price: pricing.quarterlyPrice, original: pricing.monthlyPrice * 3, duration: "3 Bulan", savings: "Hemat terbaik" },
    { id: "yearly", name: "Paket Kosly Pro (1 Tahun)", price: pricing.yearlyPrice, original: 948000, duration: "1 Tahun", savings: "Hemat Rp198.000" },
  ];

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/subscription/status");
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.account) {
          setAccount(json.account);
        }
        if (json.payments) {
          setSubscriptionPayments(json.payments);
        }
        setPendingPayment(json.pendingPayment ?? null);
      }
    } catch (err) {
      console.error("Gagal mengambil status langganan:", err);
    } finally {
      setLoading(false);
    }
  };

  const verifyAndFetch = async (
    orderId: string
  ): Promise<"success" | "pending" | "failed" | null> => {
    let paymentStatus: "success" | "pending" | "failed" | null = null;
    try {
      const response = await fetch("/api/subscription/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        if (["success", "pending", "failed"].includes(result.paymentStatus)) {
          paymentStatus = result.paymentStatus;
        }
      } else {
        console.error("Verifikasi pembayaran ditolak:", result.error);
      }
    } catch (err) {
      console.error("Gagal verifikasi pembayaran:", err);
    } finally {
      await fetchStatus();
      await refreshSubscription();
    }
    return paymentStatus;
  };

  const handleSnapResult = async (
    orderId: string,
    fallback: "pending" | "closed" | "failed"
  ) => {
    const status = await verifyAndFetch(orderId);
    if (status === "success") {
      setPaymentNotice({
        type: "success",
        message: "Pembayaran terverifikasi berhasil. Masa aktif langganan telah diperbarui.",
      });
    } else if (status === "failed") {
      setPaymentNotice({
        type: "failed",
        message: "Pembayaran gagal atau kedaluwarsa. Masa aktif langganan tidak berubah.",
      });
    } else if (status === "pending") {
      setPaymentNotice(
        fallback === "closed"
          ? {
              type: "closed",
              message: "Jendela pembayaran ditutup. Transaksi belum dibayar atau masih diproses; masa aktif belum bertambah.",
            }
          : {
              type: "pending",
              message: "Pembayaran masih tertunda. Selesaikan instruksi pembayaran; masa aktif akan bertambah setelah pembayaran terverifikasi.",
            }
      );
    } else {
      setPaymentNotice({
        type: "info",
        message: fallback === "closed"
          ? "Jendela pembayaran ditutup. Status transaksi belum dapat diverifikasi; masa aktif belum bertambah."
          : "Status transaksi belum dapat diverifikasi. Masa aktif belum bertambah; silakan periksa kembali beberapa saat lagi.",
      });
    }
  };

  const launchSnapPayment = (orderId: string, token: string) => {
    if (MANUAL_BILLING_ONLY) return;
    if (!window.snap) {
      showToast({
        title: "Jendela pembayaran belum siap",
        detail: "Muat ulang halaman lalu lanjutkan transaksi kembali.",
        tone: "warning",
      });
      return;
    }
    window.snap.pay(token, {
      onSuccess: async () => handleSnapResult(orderId, "pending"),
      onPending: async () => handleSnapResult(orderId, "pending"),
      onError: async () => handleSnapResult(orderId, "failed"),
      onClose: async () => handleSnapResult(orderId, "closed"),
    });
  };

  useEffect(() => {
    if (MANUAL_BILLING_ONLY) {
      const noticeKey = "kosly_manual_billing_notice_seen";
      let alreadySeen = false;
      try {
        alreadySeen = window.sessionStorage.getItem(noticeKey) === "true";
        if (!alreadySeen) window.sessionStorage.setItem(noticeKey, "true");
      } catch (error) {
        console.warn("Tidak dapat menyimpan status modal informasi billing manual:", error);
      }
      if (!alreadySeen) setManualBillingNoticeOpen(true);
    }

    fetchStatus();
    fetch("/api/public/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setPricing({
            monthlyPrice: Number(d.settings.monthlyPrice) || 79000,
            quarterlyPrice: Number(d.settings.quarterlyPrice) || 210000,
            yearlyPrice: Number(d.settings.yearlyPrice) || 750000,
          });
        }
      })
      .catch(() => {});

    if (MANUAL_BILLING_ONLY) return;

    // Load Midtrans Snap script dynamically
    const isProd = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";
    const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "";
    const scriptUrl = isProd
      ? "https://app.midtrans.com/snap/snap.js"
      : "https://app.sandbox.midtrans.com/snap/snap.js";

    if (!document.getElementById("midtrans-snap-script")) {
      const script = document.createElement("script");
      script.id = "midtrans-snap-script";
      script.src = scriptUrl;
      script.setAttribute("data-client-key", clientKey);
      document.body.appendChild(script);
    }
  }, []);

  const renderPlanBadge = (status: PlanStatus | string) => {
    if (status === "aktif" || status === "active") return <StatusBadge variant="lunas" label="Aktif" />;
    if (status === "trial")
      return <StatusBadge variant="jatuh_tempo" label={`Trial ${account.trialDays ?? ctxAccount.trialDays ?? 7} Hari`} />;
    if (status === "tenggang")
      return <StatusBadge variant="jatuh_tempo" label="Masa Tenggang" />;
    return <StatusBadge variant="terlambat" label="Read-Only" />;
  };

  const handleCheckout = async (method: string) => {
    if (MANUAL_BILLING_ONLY) {
      showToast({
        title: "Pembayaran online sedang dinonaktifkan",
        detail: "Silakan ajukan aktivasi atau perpanjangan melalui WhatsApp Kosly.",
        tone: "info",
      });
      return;
    }
    try {
      const res = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metode: method, planType: selectedPlan }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status === 409 && json.pendingPayment) {
          setPendingPayment(json.pendingPayment);
          setPaymentNotice({
            type: "pending",
            message: "Anda masih memiliki transaksi yang berlaku. Lanjutkan pembayaran yang ada sebelum membuat transaksi baru.",
          });
          return;
        }
        showToast({ 
          title: "Gagal membuat transaksi", 
          detail: json.error || "Terjadi kesalahan saat memproses checkout.", 
          tone: "warning" 
        });
        return;
      }

      setSnapModalOpen(false);

      if (json.isSimulation) {
        setPaymentNotice({
          type: "info",
          message: "Midtrans belum dikonfigurasi. Transaksi simulasi tidak mengaktifkan atau memperpanjang langganan.",
        });
        return;
      }

      if (json.token && window.snap) {
        launchSnapPayment(json.orderId, json.token);
      } else if (json.redirectUrl) {
        window.location.href = json.redirectUrl;
      } else {
        setPaymentNotice({
          type: "info",
          message: "Jendela pembayaran tidak tersedia. Transaksi belum diverifikasi dan masa aktif tidak berubah.",
        });
      }
    } catch (err: any) {
      console.error("Checkout error:", err);
      showToast({ title: "Kesalahan Koneksi", detail: "Gagal menghubungi server pembayaran. Periksa koneksi internet Anda.", tone: "warning" });
    }
  };

  const handleCancelPendingPayment = async () => {
    if (!pendingPayment || cancelingOrderId) return;
    if (!window.confirm("Batalkan transaksi pembayaran yang masih pending?")) return;

    setCancelingOrderId(pendingPayment.orderId);
    try {
      const response = await fetch("/api/subscription/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: pendingPayment.orderId }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.paymentStatus === "success") {
          await fetchStatus();
          await refreshSubscription();
          setPaymentNotice({
            type: "success",
            message: result.error || "Pembayaran sudah berhasil diverifikasi; transaksi tidak dibatalkan.",
          });
          return;
        }
        setPaymentNotice({
          type: "failed",
          message: result.error || "Pembatalan belum dikonfirmasi Midtrans. Coba lagi.",
        });
        await fetchStatus();
        return;
      }

      await fetchStatus();
      await refreshSubscription();
      if (result.paymentStatus === "success") {
        setPaymentNotice({
          type: "success",
          message: "Pembayaran ternyata sudah berhasil dan telah diverifikasi.",
        });
      } else if (result.paymentStatus === "expired") {
        setPaymentNotice({
          type: "closed",
          message: "Transaksi telah kedaluwarsa. Anda dapat membuat transaksi baru.",
        });
      } else if (result.fallback) {
        setPaymentNotice({
          type: "closed",
          message: result.message || "Transaksi tidak aktif lagi di Kosly. Periksa status pembayaran sebelum checkout kembali.",
        });
      } else if (result.paymentStatus === "superseded") {
        setPaymentNotice({
          type: "closed",
          message: result.message || "Resume transaksi dinonaktifkan di Kosly.",
        });
      } else if (result.cancelled) {
        setPaymentNotice({
          type: "closed",
          message: result.message || "Pembayaran berhasil dibatalkan. Anda dapat membuat transaksi baru.",
        });
      } else {
        setPaymentNotice({
          type: "failed",
          message: result.message || "Status transaksi telah diperbarui.",
        });
      }
    } catch (error) {
      console.error("Gagal membatalkan pembayaran:", error);
      setPaymentNotice({
        type: "failed",
        message: "Gagal menghubungi server untuk membatalkan pembayaran.",
      });
    } finally {
      setCancelingOrderId(null);
    }
  };

  const currentPlanObj = SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlan) || SUBSCRIPTION_PLANS[0];
  const billingMessage = [
    "Halo Kosly, saya ingin mengajukan aktivasi atau perpanjangan langganan.",
    `Nama kos: ${property.namaKos || "-"}`,
    `Email pemilik: ${account.email || ctxAccount.email || "-"}`,
    `Paket: ${currentPlanObj.name} (${currentPlanObj.duration})`,
    `Harga paket: ${formatRupiah(currentPlanObj.price)}`,
  ].join("\n");
  const billingWhatsAppUrl = buildWhatsAppUrl(BILLING_WHATSAPP, billingMessage);

  const manualBillingCta = MANUAL_BILLING_ONLY ? (
    <a
      href={billingWhatsAppUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="kosly-btn-primary w-full sm:w-auto no-underline"
    >
      <WhatsAppIcon className="w-4 h-4" />
      <span>Perpanjang / Aktifkan via WhatsApp</span>
    </a>
  ) : null;

  if (loading) return <PageSkeleton variant="cards" />;

  return (
    <div className="space-y-6">
      {MANUAL_BILLING_ONLY && manualBillingNoticeOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-billing-notice-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <h2 id="manual-billing-notice-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Info Perpanjangan Langganan
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Sistem pembayaran dan berlangganan otomatis saat ini belum tersedia.
              Aktivasi atau perpanjangan paket diproses secara manual melalui WhatsApp.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => setManualBillingNoticeOpen(false)}
              className="kosly-btn-primary mt-5 w-full sm:w-auto"
            >
              OK
            </button>
          </section>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Langganan
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            {MANUAL_BILLING_ONLY
              ? "Informasi status paket, masa berlaku, harga, dan pengajuan aktivasi melalui WhatsApp."
              : "Status paket Kosly, perpanjangan otomatis via Midtrans Sandbox/Production, dan riwayat pembayaran"}
          </p>
        </div>

        {MANUAL_BILLING_ONLY ? manualBillingCta : (
          <button
            type="button"
            onClick={() => pendingPayment?.token
              ? launchSnapPayment(pendingPayment.orderId, pendingPayment.token)
              : pendingPayment
                ? undefined
                : setSnapModalOpen(true)}
            disabled={Boolean(pendingPayment && !pendingPayment.token)}
            className="kosly-btn-primary w-full sm:w-auto"
          >
            <WalletIcon className="w-4 h-4" />
            <span>{pendingPayment
              ? pendingPayment.token ? "Lanjutkan Pembayaran" : "Transaksi Pending"
              : `Perpanjang Langganan Rp${currentPlanObj.price.toLocaleString("id-ID")}`}</span>
          </button>
        )}
      </div>

      <AccountStatusBanner
        onExtend={MANUAL_BILLING_ONLY ? undefined : () => setSnapModalOpen(true)}
      />

      {MANUAL_BILLING_ONLY && (
        <section className="kosly-card p-5 space-y-3">
          <div>
            <h2 className="text-[16px] font-bold">Pilih paket</h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Harga paket akan disertakan dalam pesan WhatsApp.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <button
                key={plan.id}
                type="button"
                aria-pressed={selectedPlan === plan.id}
                onClick={() => setSelectedPlan(plan.id)}
                className="kosly-card p-4 text-left"
                style={{
                  borderColor: selectedPlan === plan.id
                    ? "var(--brand-primary)"
                    : "var(--border-color)",
                  backgroundColor: selectedPlan === plan.id
                    ? "var(--brand-soft)"
                    : "var(--bg-surface)",
                }}
              >
                <span className="block text-sm font-bold">{plan.name}</span>
                <span className="block mt-2 text-lg font-extrabold tabular-nums">
                  {formatRupiah(plan.price)}
                </span>
                <span className="block text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  {plan.duration}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!MANUAL_BILLING_ONLY && pendingPayment && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <div>
            <p className="font-bold">Transaksi pembayaran masih pending</p>
            <p className="text-sm mt-1">
              {pendingPayment.orderId} · {formatRupiah(pendingPayment.nominal)} · {pendingPayment.periodeDitambah}.
              {pendingPayment.expiresAt
                ? ` Berlaku sampai ${formatFullDateID(pendingPayment.expiresAt)}.`
                : " Tidak tersedia sesi Snap yang dapat dilanjutkan."}
              {" "}Paket aktif setelah pembayaran diverifikasi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {pendingPayment.token && (
              <button
                type="button"
                onClick={() => pendingPayment.token && launchSnapPayment(pendingPayment.orderId, pendingPayment.token)}
                className="kosly-btn-primary"
              >
                <WalletIcon className="w-4 h-4" />
                <span>Lanjutkan Pembayaran</span>
              </button>
            )}
          <button
            type="button"
            onClick={handleCancelPendingPayment}
            disabled={cancelingOrderId === pendingPayment.orderId}
            className="kosly-btn-outline shrink-0 disabled:opacity-50"
          >
            {cancelingOrderId === pendingPayment.orderId ? "Membatalkan..." : "Batalkan Pembayaran"}
          </button>
          </div>
        </div>
      )}

      {!MANUAL_BILLING_ONLY && paymentNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start justify-between gap-4 rounded-xl border p-4 text-sm ${
            paymentNotice.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : paymentNotice.type === "failed"
              ? "border-red-300 bg-red-50 text-red-900"
              : paymentNotice.type === "pending" || paymentNotice.type === "closed"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-slate-300 bg-slate-50 text-slate-800"
          }`}
        >
          <p>{paymentNotice.message}</p>
          <button
            type="button"
            aria-label="Tutup pemberitahuan pembayaran"
            onClick={() => setPaymentNotice(null)}
            className="shrink-0"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Current Plan Card */}
      <section className="kosly-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <span className="text-[13px] font-semibold" style={{ color: "var(--text-muted)" }}>
              Paket langganan aktif saat ini
            </span>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <h2 className="text-[24px] sm:text-[28px] font-extrabold">
                {account.planName || ctxAccount.planName || (account.planStatus === "trial" ? `Trial ${account.trialDays ?? ctxAccount.trialDays ?? 7} Hari` : "Paket Kosly Pro")}
              </h2>
              {renderPlanBadge(account.planStatus)}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="flex items-center sm:justify-end gap-2.5 flex-wrap">
              <span className="text-[16px] line-through font-semibold tabular-nums" style={{ color: "var(--text-muted)" }}>
                {formatRupiah(currentPlanObj.original)}
              </span>
              <span className="text-[28px] font-extrabold tabular-nums" style={{ color: "var(--brand-primary)" }}>
                {formatRupiah(currentPlanObj.price)}
              </span>
              <span
                className="px-2.5 py-1 rounded-[8px] text-[12px] font-extrabold tabular-nums"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand-secondary)",
                }}
              >
                {currentPlanObj.savings}
              </span>
            </div>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              {currentPlanObj.duration} · harga paket pilihan
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="kosly-card p-4 space-y-1.5 tabular-nums">
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              {account.planStatus === "trial"
                ? "Masa trial berakhir"
                : "Masa berlaku hingga"}
            </span>
            <p className="text-[16px] font-bold" suppressHydrationWarning>
              {formatFullDateID(
                account.planStatus === "trial"
                  ? account.trialEndsAt
                  : account.subscriptionEndsAt
              )}
            </p>
          </div>

          <div className="kosly-card p-4 space-y-1.5 tabular-nums">
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Kapasitas akun kos
            </span>
            <p className="text-[16px] font-bold">
              1 Properti · Maksimal 40 kamar
            </p>
          </div>

          <div className="kosly-card p-4 space-y-1.5 tabular-nums">
            <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Gateway Pembayaran
            </span>
            <p className="text-[16px] font-bold">
              {MANUAL_BILLING_ONLY
                ? "Aktivasi manual melalui WhatsApp"
                : "Midtrans Snap (QRIS, VA Bank, E-Wallet)"}
            </p>
          </div>
        </div>

        {/* Included Plan Benefits */}
        <div className="space-y-3 pt-2">
          <h3 className="text-[15px] font-bold">Fasilitas & Fitur Termasuk:</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              "Manajemen kamar & penghuni kos",
              "Tagihan bulanan & kwitansi digital",
              "WhatsApp Gateway & pengingat otomatis",
              "Laporan keuangan & rekap laba rugi",
              "Ekspor data ke Excel & cetak PDF",
              "Multi-user (pemilik & penjaga)",
            ].map((benefit, idx) => (
              <div key={idx} className="flex items-center gap-2.5 text-[14px]">
                <span style={{ color: "var(--brand-secondary)" }}>
                  <CheckCircleIcon className="w-4 h-4 shrink-0" />
                </span>
                <span>{benefit}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={{ borderColor: "var(--border-color)" }}>
          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {MANUAL_BILLING_ONLY
              ? "Tim Kosly akan membantu verifikasi dan aktivasi paket melalui WhatsApp."
              : "Perpanjangan sebelum masa aktif habis akan otomatis mengakumulasi tanggal berakhir sebelumnya."}
          </p>
          {MANUAL_BILLING_ONLY ? manualBillingCta : (
            <button
              type="button"
              onClick={() => pendingPayment?.token
                ? launchSnapPayment(pendingPayment.orderId, pendingPayment.token)
                : pendingPayment
                  ? undefined
                  : setSnapModalOpen(true)}
              disabled={Boolean(pendingPayment && !pendingPayment.token)}
              className="kosly-btn-primary shrink-0"
            >
              <WalletIcon className="w-4 h-4" />
              <span>{pendingPayment
                ? pendingPayment.token ? "Lanjutkan Pembayaran" : "Transaksi Pending"
                : "Perpanjang Langganan Sekarang"}</span>
            </button>
          )}
        </div>
      </section>

      {/* Subscription Payment History */}
      <section className="kosly-card p-5 space-y-4">
        <h2 className="text-[20px] font-bold">Riwayat Pembayaran Langganan</h2>

        {subscriptionPayments.length === 0 ? (
          <p className="text-[14px] py-4 text-center" style={{ color: "var(--text-muted)" }}>
            Belum ada riwayat pembayaran langganan.
          </p>
        ) : (
          <>
            <div className="hidden sm:block overflow-x-auto kosly-surface">
              <table className="w-full text-left border-collapse tabular-nums">
                <thead>
                  <tr
                    className="border-b text-[13px]"
                    style={{
                      borderColor: "var(--border-color)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <th className="py-3 px-4 font-semibold">Nomor Transaksi</th>
                    <th className="py-3 px-4 font-semibold">Tanggal</th>
                    <th className="py-3 px-4 font-semibold">Metode</th>
                    <th className="py-3 px-4 font-semibold">Durasi</th>
                    <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptionPayments.map((sp) => {
                    const statusLower = (sp.status || "").toLowerCase();
                    const isSuccess = ["success", "paid", "settlement", "capture", "berhasil"].includes(statusLower);
                    const isPending = statusLower === "pending";
                    const statusLabel = statusLower === "cancelled" || statusLower === "canceled" || statusLower === "superseded"
                      ? "Dibatalkan"
                      : statusLower === "expired"
                        ? "Kedaluwarsa"
                        : "Gagal";
                    return (
                      <tr
                        key={sp.id}
                        className="border-b last:border-b-0"
                        style={{ borderColor: "var(--border-color)" }}
                      >
                        <td className="py-3 px-4 font-semibold">{sp.midtransOrderId}</td>
                        <td className="py-3 px-4">{formatDateID(sp.dibayarPada)}</td>
                        <td className="py-3 px-4">{sp.metode}</td>
                        <td className="py-3 px-4">{sp.periodeDitambah}</td>
                        <td className="py-3 px-4 text-right font-bold">
                          {formatRupiah(sp.nominal)}
                        </td>
                        <td className="py-3 px-4">
                          {isSuccess ? (
                            <StatusBadge variant="lunas" label="Berhasil" />
                          ) : isPending ? (
                            <StatusBadge variant="jatuh_tempo" label="Pending" />
                          ) : (
                            <StatusBadge variant="terlambat" label={statusLabel} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden space-y-2.5">
              {subscriptionPayments.map((sp) => {
                const statusLower = (sp.status || "").toLowerCase();
                const isSuccess = ["success", "paid", "settlement", "capture", "berhasil"].includes(statusLower);
                const isPending = statusLower === "pending";
                const statusLabel = statusLower === "cancelled" || statusLower === "canceled" || statusLower === "superseded"
                  ? "Dibatalkan"
                  : statusLower === "expired"
                    ? "Kedaluwarsa"
                    : "Gagal";
                return (
                  <div key={sp.id} className="kosly-surface p-4 space-y-1.5 tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold">{sp.midtransOrderId}</span>
                      {isSuccess ? (
                        <StatusBadge variant="lunas" label="Berhasil" />
                      ) : isPending ? (
                        <StatusBadge variant="jatuh_tempo" label="Pending" />
                      ) : (
                        <StatusBadge variant="terlambat" label={statusLabel} />
                      )}
                    </div>
                    <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                      {formatDateID(sp.dibayarPada)} · {sp.metode} · {sp.periodeDitambah}
                    </p>
                    <p className="text-[16px] font-extrabold">{formatRupiah(sp.nominal)}</p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {!MANUAL_BILLING_ONLY && snapModalOpen && (
        <MidtransRenewalModal
          selectedPlan={selectedPlan}
          setSelectedPlan={setSelectedPlan}
          onConfirm={(method) => handleCheckout(method)}
          onClose={() => setSnapModalOpen(false)}
          effectiveEndDate={
            account.planStatus === "trial"
              ? account.trialEndsAt
              : account.subscriptionEndsAt
          }
        />
      )}
    </div>
  );
}

function MidtransRenewalModal({
  selectedPlan,
  setSelectedPlan,
  onConfirm,
  onClose,
  effectiveEndDate,
}: {
  selectedPlan: string;
  setSelectedPlan: (plan: string) => void;
  onConfirm: (method: string) => void;
  onClose: () => void;
  effectiveEndDate?: string;
}) {
  const [selectedChannel, setSelectedChannel] = useState(PAYMENT_CHANNELS[0].id);

  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlan) || SUBSCRIPTION_PLANS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="midtrans-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92dvh] overflow-hidden flex flex-col">
        <div className="shrink-0 flex items-start justify-between gap-4 p-6 pb-4 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <h2 id="midtrans-title" className="text-[20px] font-bold">
              Pembayaran Langganan (Midtrans Snap)
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Pilih durasi paket dan metode pembayaran yang Anda inginkan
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

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {/* Plan Selection */}
        <div className="space-y-2">
          <label className="text-[14px] font-semibold">Pilih Paket Langganan:</label>
          <div className="grid grid-cols-1 gap-2">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <div
                key={plan.id}
                onClick={() => setSelectedPlan(plan.id)}
                className="kosly-card p-3.5 flex items-center justify-between cursor-pointer"
                style={{
                  borderColor:
                    selectedPlan === plan.id
                      ? "var(--brand-primary)"
                      : "var(--border-color)",
                  backgroundColor:
                    selectedPlan === plan.id
                      ? "var(--brand-soft)"
                      : "var(--bg-surface)",
                }}
              >
                <div>
                  <p className="text-[14px] font-bold">{plan.name}</p>
                  <span className="text-[12px]" style={{ color: "var(--brand-secondary)" }}>
                    {plan.savings}
                  </span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="text-[13px] line-through mr-2" style={{ color: "var(--text-muted)" }}>
                    Rp{plan.original.toLocaleString("id-ID")}
                  </span>
                  <span className="text-[16px] font-extrabold" style={{ color: "var(--brand-primary)" }}>
                    Rp{plan.price.toLocaleString("id-ID")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Payment Channel */}
        <div className="space-y-3 pt-2">
          <label className="text-[14px] font-semibold">Metode Pembayaran:</label>
          <div className="space-y-2.5">
            {PAYMENT_CHANNELS.map((ch) => (
              <label
                key={ch.id}
                className="kosly-card min-h-[52px] px-4 py-3 flex items-center gap-3.5 cursor-pointer transition-all active:scale-[0.98]"
                style={{
                  borderColor:
                    selectedChannel === ch.id
                      ? "var(--brand-primary)"
                      : "var(--border-color)",
                  backgroundColor:
                    selectedChannel === ch.id
                      ? "var(--brand-soft)"
                      : "var(--bg-surface)",
                  borderWidth: selectedChannel === ch.id ? "2px" : "1px",
                }}
              >
                <div className="relative flex items-center justify-center w-5 h-5">
                  <input
                    type="radio"
                    name="midtransChannel"
                    checked={selectedChannel === ch.id}
                    onChange={() => setSelectedChannel(ch.id)}
                    className="sr-only"
                  />
                  <div className={`w-5 h-5 rounded-full border-2 transition-colors ${selectedChannel === ch.id ? 'border-[var(--brand-primary)]' : 'border-slate-300 dark:border-slate-600'}`}>
                    {selectedChannel === ch.id && (
                      <div className="absolute inset-0 m-auto w-2.5 h-2.5 rounded-full bg-[var(--brand-primary)]" />
                    )}
                  </div>
                </div>
                <span className={`text-[14px] font-bold ${selectedChannel === ch.id ? 'text-[var(--brand-primary)]' : 'text-[var(--text-primary)]'}`}>
                  {ch.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        </div>

        <div className="shrink-0 sticky bottom-0 bg-[var(--bg-surface)] p-4 sm:p-5 border-t flex items-center justify-between gap-3" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
              Total Pembayaran ({currentPlan.duration})
            </span>
            <p className="text-[20px] font-extrabold tabular-nums">
              Rp{currentPlan.price.toLocaleString("id-ID")}
            </p>
            {effectiveEndDate && (
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                Masa berlaku efektif: {formatFullDateID(effectiveEndDate)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="kosly-btn-outline"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => onConfirm(selectedChannel)}
              className="kosly-btn-primary"
            >
              Bayar Rp{currentPlan.price.toLocaleString("id-ID")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
