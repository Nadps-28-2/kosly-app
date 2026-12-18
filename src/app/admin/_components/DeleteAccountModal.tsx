"use client";

import React, { useState } from "react";
import { XIcon, TrashIcon, AlertTriangleIcon } from "@/components/Icons";

interface DeleteAccountModalProps {
  account: { id: string; namaPemilik: string; email: string };
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAccountModal({ account, onClose, onDeleted }: DeleteAccountModalProps) {
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isConfirmed = confirm === account.email;

  const handleDelete = async () => {
    if (!isConfirmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/accounts/${account.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Gagal menghapus akun");
      onDeleted();
      onClose();
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 relative">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertTriangleIcon className="w-5 h-5" />
            Hapus Akun Permanen
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-5 space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p>
            Anda akan menghapus akun milik{" "}
            <span className="font-bold text-slate-900 dark:text-slate-100">{account.namaPemilik}</span>{" "}
            secara permanen. Seluruh data properti, kamar, penghuni, dan tagihan akan ikut terhapus dan{" "}
            <span className="font-bold text-red-600 dark:text-red-400">tidak dapat dipulihkan</span>.
          </p>
          <p>
            Ketik <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{account.email}</span> untuk
            mengkonfirmasi.
          </p>
        </div>

        <input
          type="text"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder={account.email}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-hidden focus:ring-2 focus:ring-red-500 mb-4"
        />

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={!isConfirmed || loading}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-40 flex items-center gap-2"
          >
            <TrashIcon className="w-4 h-4" />
            {loading ? "Menghapus..." : "Hapus Permanen"}
          </button>
        </div>
      </div>
    </div>
  );
}
