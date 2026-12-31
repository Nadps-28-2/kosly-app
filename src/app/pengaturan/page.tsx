"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useKosly } from "@/context/KoslyContext";
import { renderWhatsAppMessage, formatDateID } from "@/lib/format";
import { LateFineType } from "@/types/kosly";
import { AccountStatusBanner } from "@/components/AccountStatusBanner";
import { PageSkeleton } from "@/components/Skeleton";
import {
  ArrowRightIcon,
  MoonIcon,
  SunIcon,
  WalletIcon,
  WhatsAppIcon,
  TrashIcon,
  EyeIcon,
  EyeOffIcon,
} from "@/components/Icons";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { authClient } from "@/lib/auth-client";
import { fetchSessionRole } from "@/lib/session-role";

type SettingsTab = "kos" | "profil" | "saran";

const TEMPLATE_VARIABLES = [
  "{nama}",
  "{kamar}",
  "{periode}",
  "{nominal}",
  "{jatuh_tempo}",
  "{denda}",
];

export default function PengaturanPage() {
  const {
    theme,
    toggleTheme,
    account,
    property,
    invoiceViews,
    isReadOnly,
    isDataLoading,
    showToast,
    updatePropertyInfo,
    updateOwnerProfile,
  } = useKosly();

  const [activeTab, setActiveTab] = useState<SettingsTab>("kos");

  // Feedback states
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [fbCategory, setFbCategory] = useState("saran");
  const [fbSubject, setFbSubject] = useState("");
  const [fbMessage, setFbMessage] = useState("");
  const [fbStatusFilter, setFbStatusFilter] = useState("semua");

  const fetchTickets = async () => {
    try {
      setTicketsLoading(true);
      const res = await fetch("/api/feedback");
      const json = await res.json();
      if (res.ok && json.success) {
        setTickets(json.tickets || []);
      }
    } catch (err) {
      console.error("Fetch tickets error:", err);
    } finally {
      setTicketsLoading(false);
    }
  };

  React.useEffect(() => {
    if (activeTab === "saran") {
      fetchTickets();
    }
  }, [activeTab]);

  const [ticketToDelete, setTicketToDelete] = useState<any | null>(null);
  const [deletingTicket, setDeletingTicket] = useState(false);

  const handleDeleteFeedback = async () => {
    if (!ticketToDelete) return;
    try {
      setDeletingTicket(true);
      const res = await fetch(`/api/feedback/${ticketToDelete.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast({ title: "Pesan dihapus", detail: "Tiket masukan/komplain berhasil dihapus.", tone: "success" });
        setTickets((prev) => prev.filter((item) => item.id !== ticketToDelete.id));
        setTicketToDelete(null);
      } else {
        showToast({ title: "Gagal menghapus", detail: json.error || "Terjadi kesalahan.", tone: "warning" });
      }
    } catch (err: any) {
      console.error("Delete feedback error:", err);
      showToast({ title: "Gagal menghapus", detail: "Koneksi ke server gagal.", tone: "warning" });
    } finally {
      setDeletingTicket(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbSubject.trim() || fbSubject.trim().length < 3) {
      showToast({ title: "Subjek terlalu pendek", detail: "Subjek minimal 3 karakter.", tone: "warning" });
      return;
    }
    if (!fbMessage.trim() || fbMessage.trim().length < 10) {
      showToast({ title: "Pesan terlalu pendek", detail: "Pesan atau kendala minimal 10 karakter.", tone: "warning" });
      return;
    }

    try {
      setSubmittingFeedback(true);
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: fbCategory,
          subject: fbSubject.trim(),
          message: fbMessage.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast({ title: "Berhasil dikirim!", detail: "Masukan/Komplain Anda telah dikirim ke Tim Kosly.", tone: "success" });
        setFbSubject("");
        setFbMessage("");
        fetchTickets();
      } else {
        showToast({ title: "Gagal mengirim", detail: json.error || "Terjadi kesalahan.", tone: "warning" });
      }
    } catch (err: any) {
      console.error("Submit feedback error:", err);
      showToast({ title: "Gagal mengirim", detail: "Koneksi ke server gagal.", tone: "warning" });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const filteredTickets = tickets.filter((t: any) => {
    if (fbStatusFilter === "semua") return true;
    return t.status === fbStatusFilter;
  });

  // Kos & Denda & WA form states
  const [namaKos, setNamaKos] = useState(property.namaKos);
  const [alamat, setAlamat] = useState(property.alamat);
  const [tanggalJatuhTempoDefault, setTanggalJatuhTempoDefault] = useState(
    String(property.tanggalJatuhTempoDefault ?? 10)
  );
  const [modeJatuhTempo, setModeJatuhTempo] = useState<"serentak" | "tanggal_masuk">(
    property.modeJatuhTempo ?? "serentak"
  );
  const [namaBank, setNamaBank] = useState(
    property.infoRekening?.namaBank ?? ""
  );
  const [nomorRekening, setNomorRekening] = useState(
    property.infoRekening?.nomorRekening ?? ""
  );
  const [atasNama, setAtasNama] = useState(
    property.infoRekening?.atasNama ?? ""
  );
  const [dendaAktif, setDendaAktif] = useState(property.aturanDenda.aktif);
  const [dendaJenis, setDendaJenis] = useState<LateFineType>(
    property.aturanDenda.jenis
  );
  const [dendaNilai, setDendaNilai] = useState(
    String(property.aturanDenda.nilai)
  );
  const [dendaHari, setDendaHari] = useState(
    String(property.aturanDenda.mulaiSetelahHari)
  );
  const [templateWa, setTemplateWa] = useState(property.templateWa);

  // Profil form states
  const [namaPemilik, setNamaPemilik] = useState(account.namaPemilik);
  const [noWaPemilik, setNoWaPemilik] = useState(account.noWa);
  const [role, setRole] = useState<"pemilik" | "penjaga" | "admin">("pemilik");
  const [profileErrors, setProfileErrors] = useState<{ nama?: string; wa?: string }>({});
  const [newEmail, setNewEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpRequested, setEmailOtpRequested] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailMessage, setEmailMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [emailResendSeconds, setEmailResendSeconds] = useState(0);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [showPasswords, setShowPasswords] = useState({ current: false, next: false, confirm: false });

  const sampleInvoice = invoiceViews[0] ?? null;

  React.useEffect(() => {
    setNamaKos(property.namaKos);
    setAlamat(property.alamat);
    setTanggalJatuhTempoDefault(String(property.tanggalJatuhTempoDefault ?? 10));
    setModeJatuhTempo(property.modeJatuhTempo ?? "serentak");
    setNamaBank(property.infoRekening?.namaBank ?? "");
    setNomorRekening(property.infoRekening?.nomorRekening ?? "");
    setAtasNama(property.infoRekening?.atasNama ?? "");
    setDendaAktif(property.aturanDenda.aktif);
    setDendaJenis(property.aturanDenda.jenis);
    setDendaNilai(String(property.aturanDenda.nilai));
    setDendaHari(String(property.aturanDenda.mulaiSetelahHari));
    setTemplateWa(property.templateWa);
  }, [property]);

  React.useEffect(() => {
    setNamaPemilik(account.namaPemilik);
    setNoWaPemilik(account.noWa);
  }, [account.namaPemilik, account.noWa]);

  React.useEffect(() => {
    fetchSessionRole()
      .then(({ json: result }) => {
        const rawRole = result.user?.role;
        setRole(rawRole === "penjaga" ? "penjaga" : rawRole === "pengelola_admin" || rawRole === "admin" ? "admin" : "pemilik");
      })
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    if (emailResendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setEmailResendSeconds((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailResendSeconds]);

  const requestEmailOtp = async () => {
    setEmailMessage(null);
    const email = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailMessage({ tone: "error", text: "Masukkan format email baru yang valid." });
      return;
    }
    setEmailLoading(true);
    try {
      const response = await (authClient as any).emailOtp.requestEmailChange({ newEmail: email });
      if (response.error) {
        setEmailMessage({ tone: "error", text: response.error.message || "OTP ganti email gagal dikirim." });
        return;
      }
      setEmailOtpRequested(true);
      setEmailResendSeconds(60);
      setEmailMessage({ tone: "success", text: `Kode OTP dikirim ke ${email}.` });
    } catch {
      setEmailMessage({ tone: "error", text: "Tidak dapat menghubungi layanan OTP." });
    } finally {
      setEmailLoading(false);
    }
  };

  const confirmEmailChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setEmailMessage(null);
    if (!/^\d{6}$/.test(emailOtp.trim())) {
      setEmailMessage({ tone: "error", text: "Kode OTP harus 6 digit." });
      return;
    }
    setEmailLoading(true);
    try {
      const response = await (authClient as any).emailOtp.changeEmail({
        newEmail: newEmail.trim().toLowerCase(),
        otp: emailOtp.trim(),
      });
      if (response.error) {
        setEmailMessage({ tone: "error", text: response.error.message || "Verifikasi OTP ganti email gagal." });
        return;
      }
      setEmailOtp("");
      setEmailOtpRequested(false);
      setNewEmail("");
      setEmailMessage({ tone: "success", text: "Email berhasil diubah dan diverifikasi." });
      showToast({ title: "Email berhasil diubah", detail: "Silakan gunakan email baru untuk login berikutnya.", tone: "success" });
    } catch {
      setEmailMessage({ tone: "error", text: "Tidak dapat memproses ganti email." });
    } finally {
      setEmailLoading(false);
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ tone: "error", text: "Konfirmasi password baru tidak sama." });
      return;
    }
    setPasswordLoading(true);
    try {
      const response = await fetch("/api/account/security/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setPasswordMessage({ tone: "error", text: result.error || "Password gagal diubah." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({ tone: "success", text: "Password berhasil diubah." });
      showToast({ title: "Password berhasil diubah", tone: "success" });
    } catch {
      setPasswordMessage({ tone: "error", text: "Tidak dapat menghubungi server." });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleSaveKosAndRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const saved = await updatePropertyInfo(
      namaKos,
      alamat,
      Math.max(1, Math.min(31, Number(tanggalJatuhTempoDefault) || 10)),
      {
        infoRekening: {
          namaBank: namaBank.trim(),
          nomorRekening: nomorRekening.trim(),
          atasNama: atasNama.trim(),
        },
        aturanDenda: {
          aktif: dendaAktif,
          jenis: dendaJenis,
          nilai: Math.max(0, Number(dendaNilai) || 0),
          mulaiSetelahHari: Math.max(0, Number(dendaHari) || 0),
        },
        templateWa: templateWa.trim(),
        modeJatuhTempo,
      }
    );
    if (!saved) return;
    window.dispatchEvent(new Event("kosly:onboarding-due-settings-saved"));
    showToast({ title: "Pengaturan kos diperbarui", detail: "Perubahan informasi kos dan aturan denda berhasil disimpan.", tone: "success" });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    // Client-side validation
    const errors: { nama?: string; wa?: string } = {};
    if (!namaPemilik.trim()) errors.nama = "Nama pemilik tidak boleh kosong.";
    if (!noWaPemilik.trim()) {
      errors.wa = "Nomor WhatsApp tidak boleh kosong.";
    } else if (!/^\d+$/.test(noWaPemilik.trim())) {
      errors.wa = "Nomor WhatsApp hanya boleh berisi angka.";
    }

    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) return;

    await updateOwnerProfile(namaPemilik.trim(), noWaPemilik.trim(), role);
  };

  // Expanded tickets for accordion
  const [expandedTickets, setExpandedTickets] = useState<Record<string, boolean>>({});
  const toggleTicket = (id: string) => {
    setExpandedTickets(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (isDataLoading) return <PageSkeleton variant="settings" />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
            Pengaturan Kos & Akun
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
            Kelola identitas kos, aturan denda keterlambatan, template WhatsApp, serta profil Anda
          </p>
        </div>

        <Link href="/langganan" className="kosly-btn-outline no-underline w-full sm:w-auto">
          <WalletIcon className="w-4 h-4" />
          <span>Kelola Langganan</span>
          <ArrowRightIcon className="w-4 h-4" />
        </Link>
      </div>

      <AccountStatusBanner />

      {/* Section Tabs */}
      <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Pilih bagian pengaturan">
        {(
          [
            { key: "kos", label: "Kos, Denda & WhatsApp" },
            { key: "profil", label: "Profil & Tampilan" },
            { key: "saran", label: "Saran & Komplain" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className="min-h-[40px] px-4 rounded-[10px] border text-[14px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: active
                  ? "var(--brand-primary)"
                  : "var(--bg-surface)",
                borderColor: active
                  ? "var(--brand-primary)"
                  : "var(--border-color)",
                color: active ? "#FFFFFF" : "var(--text-primary)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Kos, Denda & Template WhatsApp */}
      {activeTab === "kos" && (
        <form onSubmit={handleSaveKosAndRules} className="space-y-6">
          <section className="kosly-surface p-5 sm:p-6 space-y-4">
            <h2 className="text-[20px] font-bold">Data Kos</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-namakos" className="block text-[14px] font-semibold mb-1.5">
                  Nama kos
                </label>
                <input
                  id="set-namakos"
                  type="text"
                  value={namaKos}
                  disabled={isReadOnly}
                  onChange={(e) => setNamaKos(e.target.value)}
                  required
                  className="kosly-input"
                />
              </div>
              <div>
                <label htmlFor="set-alamat" className="block text-[14px] font-semibold mb-1.5">
                  Alamat singkat
                </label>
                <input
                  id="set-alamat"
                  type="text"
                  value={alamat}
                  disabled={isReadOnly}
                  onChange={(e) => setAlamat(e.target.value)}
                  className="kosly-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-due-mode" className="block text-[14px] font-semibold mb-1.5">
                  Mode jatuh tempo tagihan
                </label>
                <select
                  id="set-due-mode"
                  data-tour="due-mode-options"
                  value={modeJatuhTempo}
                  disabled={isReadOnly}
                  onChange={(e) => setModeJatuhTempo(e.target.value as "serentak" | "tanggal_masuk")}
                  className="kosly-input sm:w-1/2"
                >
                  <option value="serentak">Serentak untuk semua penghuni</option>
                  <option value="tanggal_masuk">Sesuai tanggal masuk penghuni</option>
                </select>
                <p className="mt-1 text-[12px]" style={{ color: "var(--text-muted)" }}>
                  Tagihan yang sudah dibuat tidak berubah. Tanggal jatuh tempo lama per penghuni hanya dipertahankan sebagai fallback data, bukan mengubah tanggal tagihan yang tersimpan.
                </p>
              </div>
              {modeJatuhTempo === "serentak" && (
                <div className="sm:col-span-2">
                  <label htmlFor="set-jatuh-tempo" className="block text-[14px] font-semibold mb-1.5">
                    Tanggal jatuh tempo serentak (1–31)
                  </label>
                  <input
                    id="set-jatuh-tempo"
                    type="number"
                    min={1}
                    max={31}
                    value={tanggalJatuhTempoDefault}
                    disabled={isReadOnly}
                    onChange={(e) => setTanggalJatuhTempoDefault(e.target.value)}
                    required
                    className="kosly-input sm:w-1/2 tabular-nums"
                  />
                </div>
              )}
            </div>
          </section>

          <section className="kosly-surface p-5 sm:p-6 space-y-4">
            <h2 className="text-[20px] font-bold">Info Rekening & E-Wallet Kwitansi</h2>
            <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Detail rekening bank atau e-wallet tujuan pembayaran untuk ditampilkan pada kwitansi digital penghuni.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="bank-nama" className="block text-[14px] font-semibold mb-1.5">
                  Nama Bank / E-Wallet
                </label>
                <input
                  id="bank-nama"
                  type="text"
                  placeholder="Contoh: BCA, Dana, GoPay"
                  value={namaBank}
                  disabled={isReadOnly}
                  onChange={(e) => setNamaBank(e.target.value)}
                  className="kosly-input"
                />
              </div>
              <div>
                <label htmlFor="bank-norek" className="block text-[14px] font-semibold mb-1.5">
                  Nomor Rekening / Akun
                </label>
                <input
                  id="bank-norek"
                  type="text"
                  placeholder="Contoh: 1234567890"
                  value={nomorRekening}
                  disabled={isReadOnly}
                  onChange={(e) => setNomorRekening(e.target.value)}
                  className="kosly-input tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="bank-atasnama" className="block text-[14px] font-semibold mb-1.5">
                  Atas Nama Pemilik
                </label>
                <input
                  id="bank-atasnama"
                  type="text"
                  placeholder="Contoh: Ratna Dewi"
                  value={atasNama}
                  disabled={isReadOnly}
                  onChange={(e) => setAtasNama(e.target.value)}
                  className="kosly-input"
                />
              </div>
            </div>
          </section>

          <section className="kosly-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-[20px] font-bold">
                  Aturan Denda Keterlambatan Otomatis
                </h2>
                <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
                  Denda otomatis menempel pada tagihan terlambat. Perubahan berlaku juga untuk tagihan yang sedang terlambat.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer text-[14px] font-semibold">
                <input
                  type="checkbox"
                  checked={dendaAktif}
                  disabled={isReadOnly}
                  onChange={(e) => setDendaAktif(e.target.checked)}
                  className="w-4 h-4 accent-[#0F6E56]"
                />
                <span>{dendaAktif ? "Aturan aktif" : "Nonaktif"}</span>
              </label>
            </div>

            {dendaAktif && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="denda-jenis" className="block text-[14px] font-semibold mb-1.5">
                    Jenis denda
                  </label>
                  <select
                    id="denda-jenis"
                    value={dendaJenis}
                    disabled={isReadOnly}
                    onChange={(e) => setDendaJenis(e.target.value as LateFineType)}
                    className="kosly-input font-semibold"
                  >
                    <option value="nominal_per_hari">Nominal tetap per hari (Rp)</option>
                    <option value="persentase_sekali">Persentase sekali dari sewa (%)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="denda-nilai" className="block text-[14px] font-semibold mb-1.5">
                    {dendaJenis === "nominal_per_hari"
                      ? "Nominal per hari (Rp)"
                      : "Persentase (%)"}
                  </label>
                  <input
                    id="denda-nilai"
                    type="number"
                    min={0}
                    step={dendaJenis === "nominal_per_hari" ? 5000 : 1}
                    value={dendaNilai}
                    disabled={isReadOnly}
                    onChange={(e) => setDendaNilai(e.target.value)}
                    className="kosly-input tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="denda-hari" className="block text-[14px] font-semibold mb-1.5">
                    Mulai berlaku setelah (hari)
                  </label>
                  <input
                    id="denda-hari"
                    type="number"
                    min={0}
                    max={30}
                    value={dendaHari}
                    disabled={isReadOnly}
                    onChange={(e) => setDendaHari(e.target.value)}
                    className="kosly-input tabular-nums"
                  />
                </div>
              </div>
            )}
          </section>

          <section className="kosly-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="kosly-icon-badge">
                <WhatsAppIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[20px] font-bold">Template Pesan WhatsApp</h2>
                <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Pesan dikirim atas nama Anda sebagai pemilik kos tanpa menyebut nama Kosly.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() =>
                    setTemplateWa((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${v}`)
                  }
                  className="kosly-btn-outline-sm text-[12px] min-h-[32px]"
                >
                  {v}
                </button>
              ))}
            </div>

            <textarea
              rows={4}
              value={templateWa}
              disabled={isReadOnly}
              onChange={(e) => setTemplateWa(e.target.value)}
              className="kosly-input resize-y py-2.5 leading-relaxed"
            />

            {sampleInvoice && (
              <div className="kosly-card p-3.5 space-y-1">
                <span className="text-[12px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  Pratinjau isi pesan
                </span>
                <p className="text-[14px] leading-relaxed whitespace-pre-wrap">
                  {renderWhatsAppMessage(templateWa, sampleInvoice)}
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                data-tour="due-mode-save"
                disabled={isReadOnly}
                className="kosly-btn-primary"
              >
                Simpan Pengaturan Kos
              </button>
            </div>
          </section>
        </form>
      )}

      {/* Tab 2: Profil Pemilik & Tampilan */}
      {activeTab === "profil" && (
        <div className="space-y-6">
          <section className="kosly-surface p-5 sm:p-6 space-y-4">
            <h2 className="text-[20px] font-bold">Status & Perpanjangan Langganan</h2>
            <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              Ringkasan status paket langganan dan masa aktif akun kos Anda.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-[12px] border" style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-color)" }}>
              <div>
                <span className="text-[12px] block" style={{ color: "var(--text-muted)" }}>Nama Paket / Plan</span>
                <span className="text-[16px] font-extrabold capitalize">{account.planName || (account.planStatus === "trial" ? `Trial ${account.trialDays ?? 14} Hari` : "Pro Bulanan")}</span>
              </div>
              <div>
                <span className="text-[12px] block" style={{ color: "var(--text-muted)" }}>Status Akun</span>
                <span className="text-[16px] font-extrabold uppercase">{account.planStatus}</span>
              </div>
              <div>
                <span className="text-[12px] block" style={{ color: "var(--text-muted)" }}>Berlaku Hingga</span>
                <span className="text-[16px] font-extrabold tabular-nums" suppressHydrationWarning>
                  {formatDateID(account.planStatus === "trial" ? account.trialEndsAt : account.subscriptionEndsAt || null)}
                </span>
              </div>
            </div>
            <div className="flex justify-end">
              <Link href="/langganan" className="kosly-btn-primary no-underline">
                <WalletIcon className="w-4 h-4" />
                <span>Kelola & Perpanjang Langganan</span>
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 kosly-surface p-5 sm:p-6 space-y-4"
            >
            <h2 className="text-[20px] font-bold">Profil Pemilik Kos</h2>
            <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Satu akun digunakan untuk satu pemilik tanpa peran staf atau login tambahan.
            </p>

            <div>
              <label htmlFor="prof-nama" className="block text-[14px] font-semibold mb-1.5">
                Nama pemilik
              </label>
              <input
                id="prof-nama"
                type="text"
                value={namaPemilik}
                disabled={isReadOnly}
                onChange={(e) => {
                  setNamaPemilik(e.target.value);
                  if (profileErrors.nama) setProfileErrors(prev => ({ ...prev, nama: undefined }));
                }}
                required
                className={`kosly-input ${profileErrors.nama ? 'border-red-500 bg-red-50/30' : ''}`}
              />
              {profileErrors.nama && (
                <p className="text-[12px] mt-1.5 font-medium text-red-600 dark:text-red-400">
                  {profileErrors.nama}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prof-wa" className="block text-[14px] font-semibold mb-1.5">
                Nomor WhatsApp pemilik
              </label>
              <input
                id="prof-wa"
                type="tel"
                value={noWaPemilik}
                disabled={isReadOnly}
                onChange={(e) => {
                  setNoWaPemilik(e.target.value);
                  if (profileErrors.wa) setProfileErrors(prev => ({ ...prev, wa: undefined }));
                }}
                required
                className={`kosly-input tabular-nums ${profileErrors.wa ? 'border-red-500 bg-red-50/30' : ''}`}
              />
              {profileErrors.wa && (
                <p className="text-[12px] mt-1.5 font-medium text-red-600 dark:text-red-400">
                  {profileErrors.wa}
                </p>
              )}
            </div>

            <div>
              <span className="block text-[14px] font-semibold mb-1.5">Email akun</span>
              <input
                type="email"
                value={account.email}
                disabled
                className="kosly-input"
              />
            </div>

            <div>
              <label htmlFor="prof-role" className="block text-[14px] font-semibold mb-1.5">Role pengelola kos</label>
              <select
                id="prof-role"
                value={role}
                disabled={isReadOnly}
                onChange={(event) => setRole(event.target.value as "pemilik" | "penjaga" | "admin")}
                className="kosly-input"
              >
                <option value="pemilik">Pemilik</option>
                <option value="penjaga">Penjaga</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={isReadOnly} className="kosly-btn-primary">
                Simpan Profil
              </button>
            </div>
          </form>

          <section className="lg:col-span-5 kosly-surface p-5 sm:p-6 space-y-4 h-fit">
            <h2 className="text-[20px] font-bold">Tampilan Warna</h2>
            <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
              Pilih mode warna terang atau gelap. Pilihan disimpan langsung pada perangkat Anda.
            </p>

            <button
              type="button"
              onClick={toggleTheme}
              className="kosly-btn-outline w-full justify-between"
            >
              <span className="flex items-center gap-2">
                {theme === "light" ? (
                  <SunIcon className="w-4 h-4" />
                ) : (
                  <MoonIcon className="w-4 h-4" />
                )}
                <span>
                  {theme === "light"
                    ? "Ubah ke Mode Gelap"
                    : "Ubah ke Mode Terang"}
                </span>
              </span>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Saat ini: {theme === "light" ? "Terang" : "Gelap"}
              </span>
            </button>
          </section>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="kosly-surface p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-[20px] font-bold">Ganti Email dengan OTP</h2>
                <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
                  Email saat ini: {account.email}
                </p>
              </div>
              <form onSubmit={confirmEmailChange} className="space-y-4">
                <div>
                  <label htmlFor="security-new-email" className="block text-[14px] font-semibold mb-1.5">Email baru</label>
                  <input
                    id="security-new-email"
                    type="email"
                    value={newEmail}
                    onChange={(event) => setNewEmail(event.target.value)}
                    disabled={emailLoading || emailOtpRequested}
                    className="kosly-input"
                    required
                  />
                </div>
                {!emailOtpRequested ? (
                  <button type="button" onClick={requestEmailOtp} disabled={emailLoading} className="kosly-btn-primary">
                    {emailLoading ? "Mengirim..." : "Kirim OTP"}
                  </button>
                ) : (
                  <>
                    <div>
                      <label htmlFor="security-email-otp" className="block text-[14px] font-semibold mb-1.5">Kode OTP 6 digit</label>
                      <input
                        id="security-email-otp"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailOtp}
                        onChange={(event) => setEmailOtp(event.target.value.replace(/\D/g, ""))}
                        className="kosly-input tabular-nums"
                        required
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="submit" disabled={emailLoading} className="kosly-btn-primary">
                        {emailLoading ? "Memverifikasi..." : "Konfirmasi Ganti Email"}
                      </button>
                      <button
                        type="button"
                        disabled={emailLoading || emailResendSeconds > 0}
                        onClick={requestEmailOtp}
                        className="kosly-btn-outline"
                      >
                        {emailResendSeconds > 0 ? `Kirim ulang (${emailResendSeconds}s)` : "Kirim ulang OTP"}
                      </button>
                    </div>
                  </>
                )}
              </form>
              {emailMessage && (
                <p className={`text-[13px] font-medium ${emailMessage.tone === "error" ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                  {emailMessage.text}
                </p>
              )}
            </section>

            <form onSubmit={handleChangePassword} className="kosly-surface p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-[20px] font-bold">Ganti Password</h2>
                <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
                  Minimal 8 karakter, mengandung huruf besar, huruf kecil, dan angka.
                </p>
              </div>
              {([
                ["current", "Password lama", currentPassword, setCurrentPassword],
                ["next", "Password baru", newPassword, setNewPassword],
                ["confirm", "Konfirmasi password baru", confirmPassword, setConfirmPassword],
              ] as const).map(([key, label, value, setter]) => (
                <div key={key}>
                  <label className="block text-[14px] font-semibold mb-1.5" htmlFor={`security-password-${key}`}>{label}</label>
                  <div className="relative">
                    <input
                      id={`security-password-${key}`}
                      type={showPasswords[key] ? "text" : "password"}
                      value={value}
                      onChange={(event) => setter(event.target.value)}
                      disabled={passwordLoading}
                      className="kosly-input pr-11"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                      aria-label={showPasswords[key] ? "Sembunyikan password" : "Tampilkan password"}
                    >
                      {showPasswords[key] ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}
              <label className="flex items-start gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={revokeOtherSessions}
                  onChange={(event) => setRevokeOtherSessions(event.target.checked)}
                  disabled={passwordLoading}
                  className="mt-0.5"
                />
                <span>Keluar dari sesi lain setelah password diubah. Sesi aktif ini tetap dipertahankan.</span>
              </label>
              {passwordMessage && (
                <p className={`text-[13px] font-medium ${passwordMessage.tone === "error" ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                  {passwordMessage.text}
                </p>
              )}
              <div className="flex justify-end">
                <button type="submit" disabled={passwordLoading} className="kosly-btn-primary">
                  {passwordLoading ? "Memproses..." : "Ganti Password"}
                </button>
              </div>
            </form>
          </div>

          <p className="text-[12px] rounded-[10px] border p-3" style={{ color: "var(--text-muted)", borderColor: "var(--border-color)" }}>
            Catatan handover: urutan siap pakai—ganti email, ganti password, lalu cek login pemilik kos dengan kredensial baru.
          </p>
        </div>
      )}

      {/* SARAN & KOMPLAIN TAB */}
      {activeTab === "saran" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmitFeedback}
            className="lg:col-span-5 kosly-surface p-5 sm:p-6 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-[20px] font-bold">Kirim Masukan, Saran & Komplain</h2>
              <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
                Punya ide fitur baru, saran pengembangan, atau kendala/bug? Sampaikan langsung kepada Tim Kosly.
              </p>
            </div>

            <div>
              <label htmlFor="fb-cat" className="block text-[14px] font-semibold mb-1.5">
                Kategori
              </label>
              <select
                id="fb-cat"
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value)}
                className="kosly-input"
              >
                <option value="saran">Saran Fitur</option>
                <option value="masukan">Masukan Umum</option>
                <option value="bug">Kendala / Bug Aplikasi</option>
                <option value="komplain">Komplain Layanan</option>
              </select>
            </div>

            <div>
              <label htmlFor="fb-subj" className="block text-[14px] font-semibold mb-1.5">
                Subjek
              </label>
              <input
                id="fb-subj"
                type="text"
                placeholder="Contoh: Tambah fitur cetak PDF kuitansi"
                value={fbSubject}
                onChange={(e) => setFbSubject(e.target.value)}
                required
                className="kosly-input"
              />
            </div>

            <div>
              <label htmlFor="fb-msg" className="block text-[14px] font-semibold mb-1.5">
                Pesan / Keterangan
              </label>
              <textarea
                id="fb-msg"
                rows={4}
                placeholder="Jelaskan saran, masukan, atau kendala Anda secara detail..."
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                required
                className="kosly-input"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submittingFeedback}
                className="kosly-btn-primary w-full justify-center"
              >
                {submittingFeedback ? "Mengirim..." : "Kirim ke Tim Kosly"}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 kosly-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold">Riwayat Pesan Anda</h2>
                <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  Pantau status penanganan dan balasan dari Tim Kosly.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[12px] font-medium">
                {[
                  { key: "semua", label: "Semua" },
                  { key: "baru", label: "Baru" },
                  { key: "diproses", label: "Diproses" },
                  { key: "selesai", label: "Selesai" },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setFbStatusFilter(st.key)}
                    className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                      fbStatusFilter === st.key
                        ? "bg-white dark:bg-slate-700 shadow-sm font-bold text-slate-900 dark:text-white"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {ticketsLoading ? (
              <div className="py-12 text-center text-[14px]" style={{ color: "var(--text-muted)" }}>
                Memuat riwayat pesan...
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
                <p className="text-[14px] font-medium" style={{ color: "var(--text-muted)" }}>
                  Belum ada pesan atau tiket yang dikirim dengan filter ini.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {filteredTickets.map((t: any) => {
                  const statusColors: Record<string, string> = {
                    baru: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                    diproses: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
                    selesai: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
                  };
                  const categoryLabels: Record<string, string> = {
                    saran: "Saran Fitur",
                    masukan: "Masukan Umum",
                    bug: "Kendala / Bug",
                    komplain: "Komplain Layanan",
                  };
                  const isExpanded = expandedTickets[t.id];
                  
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTicket(t.id)}
                        className="w-full text-left p-4 flex flex-col gap-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {categoryLabels[t.category] || t.category}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${statusColors[t.status] || ""}`}>
                              {t.status}
                            </span>
                          </div>
                          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                            {formatDateID(t.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                            {t.subject}
                          </h3>
                          <span className="shrink-0 transition-transform duration-200" style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                          </span>
                        </div>
                        
                        {!isExpanded && (
                          <p className="text-[13px] text-slate-500 dark:text-slate-400 truncate max-w-[90%]">
                            {t.message}
                          </p>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                            <p className="text-[14px] text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                              {t.message}
                            </p>
                          </div>

                          {t.adminReply && (
                            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 space-y-1.5 shadow-xs">
                              <div className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-800 dark:text-emerald-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                <span>Balasan Tim Kosly</span>
                              </div>
                              <p className="text-[13px] text-emerald-900 dark:text-emerald-200 whitespace-pre-line leading-relaxed">
                                {t.adminReply}
                              </p>
                            </div>
                          )}

                          <div className="flex items-center justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTicketToDelete(t);
                              }}
                              className="kosly-btn-outline text-[12px] py-1 px-2.5 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <TrashIcon className="w-3.5 h-3.5" />
                              <span>Hapus Pesan</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(ticketToDelete)}
        title="Hapus Tiket Saran & Komplain"
        message={`Apakah Anda yakin ingin menghapus tiket dengan subjek "${ticketToDelete?.subject || ''}"?`}
        confirmText={deletingTicket ? "Menghapus..." : "Hapus Pesan"}
        tone="danger"
        isLoading={deletingTicket}
        onClose={() => setTicketToDelete(null)}
        onConfirm={handleDeleteFeedback}
      />
    </div>
  );
}
