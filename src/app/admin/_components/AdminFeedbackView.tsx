"use client";

import React, { useEffect, useState } from "react";
import { SearchIcon, RefreshIcon, CheckCircleIcon, ClockIcon, AlertTriangleIcon, MessageSquareIcon, TrashIcon } from "@/components/Icons";
import { formatDateID } from "@/lib/format";
import { ConfirmModal } from "@/components/modals/ConfirmModal";

interface AdminFeedbackViewProps {
  showToast: (msg: string) => void;
}

export function AdminFeedbackView({ showToast }: AdminFeedbackViewProps) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStatuses, setReplyStatuses] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [ticketToDelete, setTicketToDelete] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchFeedback = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/feedback");
      const json = await res.json();
      if (res.ok && json.success) {
        setTickets(json.tickets || []);
        setError(null);
      } else {
        throw new Error(json.error || "Gagal memuat data masukan & komplain");
      }
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan saat memuat data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeedback();
  }, []);

  const handleUpdateStatus = async (id: string, newStatus: string, adminReplyVal?: string) => {
    try {
      setUpdatingId(id);
      const payload: any = { status: newStatus };
      if (adminReplyVal !== undefined) {
        payload.adminReply = adminReplyVal;
      }

      const res = await fetch(`/api/admin/feedback/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast("Tiket berhasil diperbarui.");
        setReplyingId(null);
        if (json.ticket) {
          setTickets((prev) =>
            prev.map((item) => (item.id === id ? json.ticket : item))
          );
        } else {
          fetchFeedback();
        }
      } else {
        showToast(json.error || "Gagal memperbarui tiket.");
      }
    } catch (err: any) {
      console.error("Update ticket error:", err);
      showToast("Koneksi gagal.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!ticketToDelete) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/admin/feedback/${ticketToDelete.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast("Tiket berhasil dihapus.");
        setTickets((prev) => prev.filter((item) => item.id !== ticketToDelete.id));
        setTicketToDelete(null);
      } else {
        showToast(json.error || "Gagal menghapus tiket.");
      }
    } catch (err: any) {
      console.error("Delete ticket error:", err);
      showToast("Koneksi gagal.");
    } finally {
      setDeleting(false);
    }
  };

  const handleStartReply = (t: any) => {
    setReplyingId(t.id);
    setReplyText(t.adminReply || "");
    setReplyStatuses((prev) => ({
      ...prev,
      [t.id]: prev[t.id] ?? (t.status === "baru" || t.status === "diproses" ? "selesai" : t.status),
    }));
  };

  const filteredTickets = tickets.filter((t: any) => {
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    const matchesCategory = categoryFilter === "all" || t.category === categoryFilter;
    const matchesSearch =
      (t.kosName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.userEmail || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.subject || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.message || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesCategory && matchesSearch;
  });

  const newCount = tickets.filter((t) => t.status === "baru").length;

  return (
    <div className="space-y-6">
      {/* Top Banner / Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-[20px] font-extrabold text-slate-900 dark:text-white">
              Pusat Masukan, Saran & Komplain
            </h2>
            {newCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {newCount} Baru
              </span>
            )}
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
            Kelola saran fitur, masukan umum, laporan bug, dan komplain layanan dari seluruh pemilik kos.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchFeedback}
          className="kosly-btn-outline self-start sm:self-auto"
        >
          <RefreshIcon className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          {/* Status filter */}
          <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl text-xs font-medium">
            {[
              { key: "all", label: "Semua Status" },
              { key: "baru", label: "Baru" },
              { key: "diproses", label: "Diproses" },
              { key: "selesai", label: "Selesai" },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  statusFilter === st.key
                    ? "bg-emerald-600 text-white font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Category filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="kosly-input text-xs py-2 w-auto"
          >
            <option value="all">Semua Kategori</option>
            <option value="saran">Saran Fitur</option>
            <option value="masukan">Masukan Umum</option>
            <option value="bug">Kendala / Bug</option>
            <option value="komplain">Komplain Layanan</option>
          </select>
        </div>

        {/* Search input */}
        <div className="relative w-full lg:w-72">
          <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari pesan, kos, atau email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="kosly-input pl-10 text-xs py-2.5 w-full"
          />
        </div>
      </div>

      {/* Ticket List */}
      {loading ? (
        <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
          Memuat daftar masukan & komplain...
        </div>
      ) : error ? (
        <div className="py-12 text-center rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-300 p-6 text-sm">
          {error}
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="py-20 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Tidak ada tiket atau masukan yang sesuai dengan filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTickets.map((t: any) => {
            const statusColors: Record<string, string> = {
              baru: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800",
              diproses: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800",
              selesai: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
            };
            const categoryLabels: Record<string, string> = {
              saran: "Saran Fitur",
              masukan: "Masukan Umum",
              bug: "Kendala / Bug",
              komplain: "Komplain Layanan",
            };

            const isReplying = replyingId === t.id;

            return (
              <div
                key={t.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs"
              >
                {/* Header info */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {categoryLabels[t.category] || t.category}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider border ${statusColors[t.status] || ""}`}>
                      Status: {t.status}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      WIB: {formatDateID(t.createdAt)}
                    </span>
                  </div>

                  {/* Status quick changer & Delete button */}
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">Ubah Status:</span>
                      <select
                        value={t.status}
                        disabled={updatingId === t.id}
                        onChange={(e) => handleUpdateStatus(t.id, e.target.value)}
                        className="kosly-input text-xs py-1.5 w-auto"
                      >
                        <option value="baru">Baru</option>
                        <option value="diproses">Diproses</option>
                        <option value="selesai">Selesai</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTicketToDelete(t)}
                      className="kosly-btn-outline text-xs py-1.5 px-2.5 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                      title="Hapus Tiket"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                {/* Sender info */}
                <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span className="font-bold text-slate-900 dark:text-white">{t.kosName}</span>
                  <span>•</span>
                  <span>{t.userEmail}</span>
                </div>

                {/* Subject & Message */}
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {t.subject}
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {t.message}
                  </p>
                </div>

                {/* Admin Reply Section */}
                {t.adminReply && !isReplying && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Balasan Admin
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartReply(t)}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Edit Balasan
                      </button>
                    </div>
                    <p className="text-sm text-emerald-900 dark:text-emerald-200 whitespace-pre-line">
                      {t.adminReply}
                    </p>
                  </div>
                )}

                {/* Reply button or form */}
                {!t.adminReply && !isReplying && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleStartReply(t)}
                      className="kosly-btn-outline text-xs py-1.5 px-3"
                    >
                      Balas Pesan
                    </button>
                  </div>
                )}

                {isReplying && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Tulis Balasan untuk Pemilik Kos:
                    </label>
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Tulis tanggapan, solusi, atau konfirmasi penyelesaian..."
                      className="kosly-input text-xs"
                    />

                    {/* Status selector defaulting to Selesai if Baru or Diproses */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Status Tiket setelah Balas:
                      </span>
                      <select
                        value={replyStatuses[t.id] ?? (t.status === "baru" || t.status === "diproses" ? "selesai" : t.status)}
                        onChange={(e) => setReplyStatuses({ ...replyStatuses, [t.id]: e.target.value })}
                        className="kosly-input text-xs py-1.5 w-auto"
                      >
                        <option value="baru">Baru</option>
                        <option value="diproses">Diproses</option>
                        <option value="selesai">Selesai</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyingId(null)}
                        className="kosly-btn-outline text-xs py-1.5 px-3"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === t.id}
                        onClick={() => {
                          const statusToUse = replyStatuses[t.id] ?? (t.status === "baru" || t.status === "diproses" ? "selesai" : t.status);
                          handleUpdateStatus(t.id, statusToUse, replyText.trim());
                        }}
                        className="kosly-btn-primary text-xs py-1.5 px-4"
                      >
                        {updatingId === t.id ? "Menyimpan..." : "Kirim Balasan & Update"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(ticketToDelete)}
        title="Hapus Tiket Masukan & Komplain"
        message={`Apakah Anda yakin ingin menghapus tiket dari "${ticketToDelete?.kosName || 'Pemilik Kos'}" dengan subjek "${ticketToDelete?.subject || ''}"?`}
        confirmText={deleting ? "Menghapus..." : "Hapus Tiket"}
        tone="danger"
        isLoading={deleting}
        onClose={() => setTicketToDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
