"use client";

import React, { useEffect, useState, useTransition } from "react";
import { useSession, signOut } from "@/lib/auth-client";
import {
  UsersIcon,
  WalletIcon,
  ShieldIcon,
  SearchIcon,
  LogOutIcon,
  MoonIcon,
  SunIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ClockIcon,
  EditIcon,
  TrashIcon,
  RefreshIcon,
  MenuIcon,
  SettingsIcon,
} from "@/components/Icons";
import { formatRupiah, formatDateID } from "@/lib/format";
import { EditAccountModal } from "./_components/EditAccountModal";
import { DeleteAccountModal } from "./_components/DeleteAccountModal";
import { ManualSubscriptionModal } from "./_components/ManualSubscriptionModal";
import { AdminSidebar } from "./_components/AdminSidebar";
import { AdminSettingsView } from "./_components/AdminSettingsView";
import { AdminFeedbackView } from "./_components/AdminFeedbackView";

export default function AdminDashboardPage() {
  const { data: sessionData, isPending: sessionPending } = useSession();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"overview" | "owners" | "payments" | "feedback" | "pengaturan">("overview");
  const [feedbackCount, setFeedbackCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<any | null>(null);
  const [managingSubscriptionAccount, setManagingSubscriptionAccount] = useState<any | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };
  const [darkMode, setDarkMode] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminUserOverride, setAdminUserOverride] = useState<any>(null);
  const [refreshing, startTransition] = useTransition();

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setDarkMode(isDark);
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("kosly_theme", "dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("kosly_theme", "light");
      localStorage.setItem("theme", "light");
    }
  };

  const fetchOverview = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/overview");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal memuat data overview admin");
      }
      setData(json);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan saat memuat data");
    } finally {
      setLoading(false);
    }
  };

  const fetchFeedbackCount = async () => {
    try {
      const res = await fetch("/api/admin/feedback");
      const json = await res.json();
      if (res.ok && json.success) {
        const count = (json.tickets || []).filter((t: any) => t.status === "baru").length;
        setFeedbackCount(count);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    Promise.all([fetchOverview(), fetchFeedbackCount()]);
  }, []);

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (e) {
      // ignore
    } finally {
      window.location.href = "/masuk";
    }
  };

  const accounts = data?.accounts || [];
  const stats = data?.stats || {
    totalOwners: 0,
    activeCount: 0,
    trialCount: 0,
    suspendedCount: 0,
    totalRevenue: 0,
  };
  const recentPayments = data?.recentPayments || [];

  const filteredAccounts = accounts.filter((acc: any) => {
    const matchesSearch =
      (acc.namaPemilik || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (acc.email || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (acc.userName || "").toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === "all" || acc.planStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const adminUser = adminUserOverride || sessionData?.user;

  const getPageTitle = () => {
    if (activeTab === "overview") return "Ringkasan & Statistik";
    if (activeTab === "owners") return "Manajemen Pemilik Kos";
    if (activeTab === "payments") return "Riwayat Pembayaran Langganan";
    if (activeTab === "feedback") return "Masukan, Saran & Komplain";
    return "Pengaturan Sistem & Admin";
  };

  const getPageSubtitle = () => {
    if (activeTab === "overview") return "Pusat kendali dan performa sistem SaaS Kosly secara real-time.";
    if (activeTab === "owners") return "Kelola akun, status langganan, dan masa berlaku pemilik kos.";
    if (activeTab === "payments") return "Daftar transaksi pembayaran langganan dari seluruh pemilik kos.";
    if (activeTab === "feedback") return "Tinjau dan tanggapi saran, masukan, bug, serta komplain dari pemilik kos.";
    return "Konfigurasi harga langganan SaaS, masa trial, nama platform, dan profil Super Admin.";
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex font-sans">
      {/* Persistent Left Sidebar */}
      <AdminSidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        adminUser={adminUser}
        darkMode={darkMode}
        toggleTheme={toggleTheme}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        ownersCount={accounts.length}
        paymentsCount={recentPayments.length}
        feedbackCount={feedbackCount}
      />

      {/* Main Content Wrapper (shifted left on desktop due to w-64 sidebar) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
              aria-label="Buka menu navigasi"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate text-slate-900 dark:text-slate-100">
                {getPageTitle()}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                {getPageSubtitle()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                startTransition(() => {
                  fetchOverview();
                });
              }}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
              title="Muat Ulang Data"
            >
              <RefreshIcon className={`w-4 h-4 sm:w-5 sm:h-5 ${refreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden sm:flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 text-xs font-bold border border-red-200 dark:border-red-900 cursor-pointer transition-colors"
            >
              <LogOutIcon className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
          {error && (
            <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-center justify-between shadow-xs">
              <span>{error}</span>
              <button
                onClick={fetchOverview}
                className="underline font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {/* Section 1: Ringkasan & Statistik */}
          <section className={`space-y-8 ${activeTab !== "overview" ? "hidden" : "block"}`}>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Pemilik Kos</span>
                  <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <UsersIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  {loading ? "..." : stats.totalOwners}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Langganan Aktif</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircleIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {loading ? "..." : stats.activeCount}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Masa Trial</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <ClockIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                  {loading ? "..." : stats.trialCount}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Akun Suspended</span>
                  <div className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <AlertTriangleIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-red-600 dark:text-red-400">
                  {loading ? "..." : stats.suspendedCount}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Pendapatan</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <WalletIcon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                  {loading ? "..." : formatRupiah(stats.totalRevenue)}
                </div>
              </div>
            </div>

            {/* Quick Overview Summary & Recent Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Ringkasan Sistem</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  SaaS Kosly beroperasi secara normal dengan database PostgreSQL terhubung. Seluruh pemilik kos dapat memantau tagihan, kamar, dan penghuni secara real-time. Gunakan menu sidebar untuk navigasi cepat.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("owners")}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                  >
                    Kelola Pemilik Kos
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("payments")}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    Lihat Pembayaran
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Aktivitas Pembayaran Terbaru</h3>
                <div className="space-y-3">
                  {recentPayments.slice(0, 3).length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">Belum ada aktivitas pembayaran.</p>
                  ) : (
                    recentPayments.slice(0, 3).map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between text-xs py-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0">
                        <div>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatRupiah(parseFloat(p.nominal || 0))}</span>
                          <span className="text-slate-400 ml-2">({p.status || "Success"})</span>
                        </div>
                        <span className="text-slate-500">{p.dibayarPada ? formatDateID(new Date(p.dibayarPada).toISOString().split("T")[0]) : "-"}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Pemilik Kos */}
          <section className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden ${activeTab !== "owners" ? "hidden" : "block"}`}>
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Manajemen Akun Pemilik Kos</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kelola status langganan, paket, dan masa berlaku akun pemilik kos secara real-time.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Search */}
                <div className="relative">
                  <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama atau email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full sm:w-64 pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">Semua Status</option>
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">Pemilik & Bisnis</th>
                    <th className="py-3.5 px-4">Email / Kontak</th>
                    <th className="py-3.5 px-4">Paket</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Masa Berlaku</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Memuat data akun...
                      </td>
                    </tr>
                  ) : filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        Tidak ada akun pemilik kos yang ditemukan.
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc: any) => {
                      const expiresVal = acc.subscriptionEndsAt || acc.trialEndsAt;
                      const expiresStr = expiresVal ? formatDateID(new Date(expiresVal).toISOString().split("T")[0]) : "-";

                      const statusBg =
                        acc.planStatus === "active"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900"
                          : acc.planStatus === "suspended"
                          ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 border-red-200 dark:border-red-900"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-900";

                      return (
                        <tr key={acc.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {acc.namaPemilik || acc.userName || "Tanpa Nama"}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              ID: {acc.id.slice(0, 8)}...
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="text-slate-800 dark:text-slate-200">{acc.email || acc.userEmail || "-"}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{acc.noWa || "-"}</div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                            {acc.planName || "Trial Standar"}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusBg}`}>
                              {acc.planStatus || "trial"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                            {expiresStr}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setManagingSubscriptionAccount(acc)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 font-semibold cursor-pointer transition-colors"
                              >
                                <WalletIcon className="w-3.5 h-3.5" />
                                <span>Langganan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAccount(acc)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer transition-colors"
                              >
                                <EditIcon className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingAccount(acc)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 font-semibold cursor-pointer transition-colors"
                              >
                                <TrashIcon className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 3: Riwayat Pembayaran */}
          <section className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden ${activeTab !== "payments" ? "hidden" : "block"}`}>
            <div className="p-5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold tracking-tight">Riwayat Pembayaran Langganan</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daftar transaksi pembayaran langganan dari pemilik kos.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4">ID Transaksi</th>
                    <th className="py-3.5 px-4">ID Akun</th>
                    <th className="py-3.5 px-4">Nominal</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Tanggal Bayar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                  {recentPayments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col items-center justify-center space-y-2">
                          <WalletIcon className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                          <p className="font-semibold text-slate-700 dark:text-slate-300">Belum ada riwayat pembayaran langganan.</p>
                          <p className="text-[11px] text-slate-400">Transaksi pembayaran otomatis akan muncul di sini.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    recentPayments.map((p: any) => {
                      const payDate = p.dibayarPada ? formatDateID(new Date(p.dibayarPada).toISOString().split("T")[0]) : "-";
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                            {p.id.slice(0, 8)}...
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-500">
                            {p.accountId ? `${p.accountId.slice(0, 8)}...` : "-"}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                            {formatRupiah(parseFloat(p.nominal || 0))}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
                              {p.status || "Success"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-slate-600 dark:text-slate-400">
                            {payDate}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 4: Masukan & Komplain */}
          <section className={activeTab !== "feedback" ? "hidden" : "block"}>
            <AdminFeedbackView showToast={showToast} />
          </section>

          {/* Section 5: Pengaturan */}
          <section className={activeTab !== "pengaturan" ? "hidden" : "block"}>
            <AdminSettingsView
              onAdminUpdated={(updatedAdminUser) => {
                setAdminUserOverride(updatedAdminUser);
              }}
            />
          </section>
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-3 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Edit Account Modal / Drawer */}
      {editingAccount && (
        <EditAccountModal
          account={editingAccount}
          onClose={() => setEditingAccount(null)}
          onUpdated={fetchOverview}
        />
      )}

      {managingSubscriptionAccount && (
        <ManualSubscriptionModal
          account={managingSubscriptionAccount}
          onClose={() => setManagingSubscriptionAccount(null)}
          onUpdated={fetchOverview}
        />
      )}

      {/* Delete Account Modal */}
      {deletingAccount && (
        <DeleteAccountModal
          account={deletingAccount}
          onClose={() => setDeletingAccount(null)}
          onDeleted={() => {
            showToast(`Akun ${deletingAccount.namaPemilik} berhasil dihapus.`);
            fetchOverview();
          }}
        />
      )}
    </div>
  );
}
