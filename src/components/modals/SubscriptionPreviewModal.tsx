"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useKosly } from "@/context/KoslyContext";
import { formatFullDateID } from "@/lib/format";
import { PlanStatus } from "@/types/kosly";
import { ArrowRightIcon, CheckCircleIcon, XIcon } from "@/components/Icons";

const MANUAL_BILLING_ONLY =
  process.env.NEXT_PUBLIC_MANUAL_BILLING_ONLY === "true";

export function SubscriptionPreviewModal() {
  const {
    account,
    subscriptionModalOpen,
    setSubscriptionModalOpen,
    setAccountStatusPreview,
  } = useKosly();

  const [trialDays, setTrialDays] = useState(7);

  useEffect(() => {
    fetch("/api/public/settings")
      .then((r) => r.json())
      .then((d) => { if (d.trialDays) setTrialDays(d.trialDays); })
      .catch(() => {});
  }, []);

  const STATUS_OPTIONS: { value: PlanStatus; label: string }[] = [
    { value: "trial", label: `Masa trial (${trialDays} hari)` },
    { value: "aktif", label: "Langganan aktif" },
    { value: "tenggang", label: "Masa tenggang (3 hari)" },
    { value: "read_only", label: "Mode baca saja (read-only)" },
  ];

  if (!subscriptionModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-modal-title"
    >
      <div className="kosly-surface w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[12px] max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: "var(--border-color)" }}>
          <div>
            <h2 id="sub-modal-title" className="text-[20px] font-bold leading-snug">
              Perpanjang Langganan Kosly
            </h2>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-muted)" }}>
              Satu paket tetap untuk 1 kos hingga 40 kamar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubscriptionModalOpen(false)}
            className="p-2 rounded-[10px] border cursor-pointer"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
            aria-label="Tutup jendela"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="kosly-card p-4 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">Paket Bulanan Kosly</span>
              <span className="text-[24px] font-extrabold tabular-nums">
                Rp79.000<span className="text-[14px] font-normal" style={{ color: "var(--text-muted)" }}>/bulan</span>
              </span>
            </div>
            <ul className="space-y-1.5 text-[14px]" style={{ color: "var(--text-muted)" }}>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
                <span>Maksimal 40 kamar dan 1 properti kos</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
                {MANUAL_BILLING_ONLY ? (
                  <span>Pembayaran manual melalui WhatsApp untuk aktivasi atau perpanjangan</span>
                ) : (
                  <span>Pembayaran Midtrans Snap via QRIS, Virtual Account, atau e-wallet</span>
                )}
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 shrink-0" />
                <span>
                  Perpanjangan sebelum habis menambah 1 bulan dari tanggal berakhir lama (
                  {formatFullDateID(
                    account.planStatus === "aktif"
                      ? account.subscriptionEndsAt
                      : account.trialEndsAt
                  )}
                  )
                </span>
              </li>
            </ul>
          </div>

          {process.env.NODE_ENV === "development" && <div>
            <span className="block text-[13px] font-semibold mb-2" style={{ color: "var(--text-muted)" }}>
              Uji tampilan status akun
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = account.planStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAccountStatusPreview(opt.value)}
                    className="min-h-[40px] px-3 py-2 rounded-[10px] border text-left text-[13px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? "var(--bg-card)" : "var(--bg-surface)",
                      borderColor: active ? "var(--brand-secondary)" : "var(--border-color)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubscriptionModalOpen(false)}
              className="kosly-btn-outline w-full sm:w-auto"
            >
              Tutup
            </button>
            <Link
              href="/langganan"
              prefetch={false}
              onClick={() => setSubscriptionModalOpen(false)}
              className="kosly-btn-primary w-full sm:w-auto no-underline"
            >
              <span>Buka Halaman Langganan</span>
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
