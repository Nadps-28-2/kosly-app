"use client";

import React from "react";
import { AlertTriangleIcon, XIcon } from "@/components/Icons";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "danger" | "primary" | "warning";
  isLoading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmText = "Konfirmasi",
  cancelText = "Batal",
  tone = "primary",
  isLoading = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-md rounded-t-[16px] sm:rounded-[12px] p-6 space-y-4 shadow-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor:
                  tone === "danger"
                    ? "var(--status-terlambat-bg, #fcebeb)"
                    : tone === "warning"
                    ? "var(--status-jatuh-tempo-bg, #faeeda)"
                    : "var(--brand-soft, rgba(29, 158, 117, 0.11))",
                color:
                  tone === "danger"
                    ? "var(--status-terlambat-text, #791f1f)"
                    : tone === "warning"
                    ? "var(--status-jatuh-tempo-text, #633806)"
                    : "var(--brand-primary, #0f6e56)",
                borderColor:
                  tone === "danger"
                    ? "var(--status-terlambat-border, #f0c2c2)"
                    : tone === "warning"
                    ? "var(--status-jatuh-tempo-border, #e8ce9c)"
                    : "var(--border-color, #d3e3dd)",
              }}
            >
              <AlertTriangleIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 id="confirm-modal-title" className="text-[18px] font-bold">
                {title}
              </h2>
              <p className="text-[13px] mt-1 text-slate-600 dark:text-slate-400">
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="p-2 rounded-[10px] border cursor-pointer border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tutup"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="kosly-btn-outline min-h-[40px] px-4 text-[14px]"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`inline-flex items-center justify-center min-h-[40px] px-4 rounded-[10px] text-[14px] font-semibold text-white cursor-pointer transition-opacity ${
              tone === "danger"
                ? "bg-red-600 hover:bg-red-700"
                : "bg-[#0F6E56] hover:bg-[#0b5643]"
            }`}
          >
            {isLoading ? "Memproses..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
