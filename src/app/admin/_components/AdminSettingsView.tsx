"use client";

import React, { useEffect, useState, useTransition } from "react";
import {
  SettingsIcon,
  UploadIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  RefreshIcon,
  WalletIcon,
  ShieldIcon,
} from "@/components/Icons";

interface AdminSettingsViewProps {
  onAdminUpdated: (adminUser: { id: string; name: string; email: string; image: string | null }) => void;
}

export function AdminSettingsView({ onAdminUpdated }: AdminSettingsViewProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form states
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminImage, setAdminImage] = useState<string | null>(null);
  
  const [platformName, setPlatformName] = useState("Kosly SaaS");
  const [monthlyPrice, setMonthlyPrice] = useState("79000");
  const [quarterlyPrice, setQuarterlyPrice] = useState("210000");
  const [yearlyPrice, setYearlyPrice] = useState("750000");
  const [trialDays, setTrialDays] = useState("7");

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/settings");
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        if (text.includes("<!DOCTYPE") || text.includes("1102") || res.status >= 500) {
          throw new Error(`Server mengalami beban tinggi / batas CPU terlampaui (Error 1102 / Status ${res.status}). Silakan coba beberapa saat lagi.`);
        }
        throw new Error(`Respon server tidak valid (Status ${res.status})`);
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal memuat pengaturan admin");
      }

      if (json.adminUser) {
        setAdminName(json.adminUser.name || "");
        setAdminEmail(json.adminUser.email || "");
        setAdminImage(json.adminUser.image || null);
        onAdminUpdated(json.adminUser);
      }

      if (json.settings) {
        setPlatformName(json.settings.platformName || "Kosly SaaS");
        setMonthlyPrice(String(json.settings.monthlyPrice || "79000"));
        setQuarterlyPrice(String(json.settings.quarterlyPrice || "210000"));
        setYearlyPrice(String(json.settings.yearlyPrice || "750000"));
        setTrialDays(String(json.settings.trialDays || 14));
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Terjadi kesalahan saat memuat data" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "error", text: "Ukuran gambar maksimal 2MB." });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setAdminImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: adminName,
          image: adminImage,
          platformName,
          monthlyPrice: Number(monthlyPrice) || 79000,
          quarterlyPrice: Number(quarterlyPrice) || 210000,
          yearlyPrice: Number(yearlyPrice) || 750000,
          trialDays: Number(trialDays) || 7,
        }),
      });

      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        if (text.includes("<!DOCTYPE") || text.includes("1102") || res.status >= 500) {
          throw new Error(`Server mengalami beban tinggi / batas CPU terlampaui (Error 1102 / Status ${res.status}). Silakan coba beberapa saat lagi.`);
        }
        throw new Error(`Respon server tidak valid (Status ${res.status})`);
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal menyimpan pengaturan");
      }

      setMessage({ type: "success", text: "Pengaturan dan profil Super Admin berhasil disimpan!" });
      if (json.adminUser) {
        onAdminUpdated(json.adminUser);
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Gagal menyimpan perubahan" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        <RefreshIcon className="w-6 h-6 animate-spin mx-auto mb-2" />
        <p className="text-xs font-semibold">Memuat pengaturan sistem...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      {message && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-3 ${
            message.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200"
              : "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircleIcon className="w-5 h-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangleIcon className="w-5 h-5 shrink-0 text-red-600" />
          )}
          <span className="font-semibold">{message.text}</span>
        </div>
      )}

      {/* 1. Admin Profile Photo & Info */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-6">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Foto Profil & Identitas Super Admin
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola foto profil dan nama akun yang tampil di Super Admin Control Center.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <div className="relative group">
            {adminImage ? (
              <img
                src={adminImage}
                alt={adminName || "Admin"}
                className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-500 shadow-sm"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-2xl border-2 border-emerald-500/40 shadow-sm">
                {(adminName || "A").charAt(0).toUpperCase()}
              </div>
            )}
            <label
              htmlFor="admin-avatar-upload"
              className="absolute -bottom-2 -right-2 p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer transition-colors"
              title="Unggah Foto Profil"
            >
              <UploadIcon className="w-3.5 h-3.5" />
            </label>
            <input
              id="admin-avatar-upload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
            />
          </div>

          <div className="flex-1 w-full space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Nama Lengkap Admin
                </label>
                <input
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Email Super Admin (Read-only)
                </label>
                <input
                  type="email"
                  value={adminEmail}
                  disabled
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Subscription Pricing & System Settings */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-6">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Pengaturan Harga Langganan & Sistem SaaS
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tentukan nama platform serta harga paket langganan dan durasi uji coba (trial) bagi pemilik kos.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Nama Platform SaaS
            </label>
            <input
              type="text"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              placeholder="Contoh: Kosly SaaS Management"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Harga Bulanan (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={monthlyPrice}
                onChange={(e) => setMonthlyPrice(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Harga Triwulan / 3 Bulan (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={quarterlyPrice}
                onChange={(e) => setQuarterlyPrice(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Harga Tahunan (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={yearlyPrice}
                onChange={(e) => setYearlyPrice(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Durasi Masa Uji Coba (Trial) dalam Hari
            </label>
            <input
              type="number"
              min="1"
              max="365"
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              required
              className="w-full sm:w-1/3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Jumlah hari trial otomatis diberikan untuk setiap akun pemilik kos baru yang mendaftar.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
        >
          {saving ? (
            <>
              <RefreshIcon className="w-4 h-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              <CheckCircleIcon className="w-4 h-4" />
              <span>Simpan Perubahan Pengaturan</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
