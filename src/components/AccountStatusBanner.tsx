"use client";

import React, { useState, useEffect } from "react";
import { useKosly } from "@/context/KoslyContext";
import { diffCalendarDays, formatDateID, getWIBToday, REFERENCE_TODAY_WIB } from "@/lib/format";
import { AlertTriangleIcon, ClockIcon } from "@/components/Icons";

export function AccountStatusBanner({ onExtend }: { onExtend?: () => void }) {
  const { account, setSubscriptionModalOpen } = useKosly();

  const isProfileIncomplete = !account.noWa || !account.noWa.trim() || !account.namaPemilik || account.namaPemilik === "Pemilik Kos";
  if (isProfileIncomplete) {
    return (
      <div
        className="rounded-[12px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        style={{
          backgroundColor: "var(--status-perawatan-bg)",
          borderColor: "var(--status-perawatan-border)",
          color: "var(--status-perawatan-text)",
        }}
        role="status"
      >
        <div className="flex items-start sm:items-center gap-3">
          <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-1 sm:mt-0" />
          <p className="text-[14px]">
            <span className="font-bold">Lengkapi Profil & No. WhatsApp</span> — data profil atau nomor WhatsApp Anda masih kosong. Silakan lengkapi di menu Pengaturan agar tagihan dan kwitansi akurat.
          </p>
        </div>
        <a
          href="/pengaturan"
          className="kosly-btn-outline-sm shrink-0 self-start sm:self-auto no-underline text-center"
        >
          Lengkapi Pengaturan
        </a>
      </div>
    );
  }

  const isPaidActive =
    account.planStatus === "aktif" ||
    account.planStatus === "active" ||
    (Boolean(account.subscriptionEndsAt) &&
      account.planStatus !== "trial" &&
      account.planStatus !== "tenggang" &&
      account.planStatus !== "read_only");

  const expiresAt = isPaidActive
    ? account.subscriptionEndsAt || account.trialEndsAt || REFERENCE_TODAY_WIB
    : account.planStatus === "trial"
    ? account.trialEndsAt
    : account.subscriptionEndsAt || account.trialEndsAt || REFERENCE_TODAY_WIB;

  const todayIso = getWIBToday();
  const daysLeft = Math.max(0, diffCalendarDays(expiresAt, todayIso));
  const trialDaysLeft = Math.max(0, diffCalendarDays(account.trialEndsAt, todayIso));
  const subDaysLeft = daysLeft;

  if (isPaidActive) {
    return (
      <div
        className="kosly-card px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        role="status"
      >
        <div className="flex items-start sm:items-center gap-3">
          <ClockIcon className="w-4 h-4 shrink-0 mt-1 sm:mt-0" />
          <p className="text-[14px]">
            <span className="font-semibold">Langganan aktif</span> — berlaku hingga{" "}
            <span className="font-semibold tabular-nums" suppressHydrationWarning>
              {formatDateID(expiresAt)}
            </span>{" "}
            (<span suppressHydrationWarning>{subDaysLeft}</span> hari tersisa).
          </p>
        </div>
        <button
          type="button"
          onClick={onExtend ?? (() => setSubscriptionModalOpen(true))}
          className="kosly-btn-outline-sm shrink-0 self-start sm:self-auto"
        >
          Perpanjang langganan
        </button>
      </div>
    );
  }

  if (account.planStatus === "tenggang") {
    return (
      <div
        className="rounded-[12px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        style={{
          backgroundColor: "var(--status-jatuh-tempo-bg)",
          borderColor: "var(--status-jatuh-tempo-border)",
          color: "var(--status-jatuh-tempo-text)",
        }}
        role="alert"
      >
        <div className="flex items-start sm:items-center gap-3">
          <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-1 sm:mt-0" />
          <p className="text-[14px]">
            <span className="font-bold">Masa tenggang 3 hari</span> — seluruh fitur masih aktif, segera perpanjang Rp79.000/bulan agar catatan tidak terkunci.
          </p>
        </div>
        <button
          type="button"
          onClick={onExtend ?? (() => setSubscriptionModalOpen(true))}
          className="kosly-btn-outline-sm shrink-0 self-start sm:self-auto"
        >
          Perpanjang langganan
        </button>
      </div>
    );
  }

  if (account.planStatus === "read_only") {
    return (
      <div
        className="rounded-[12px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        style={{
          backgroundColor: "var(--status-terlambat-bg)",
          borderColor: "var(--status-terlambat-border)",
          color: "var(--status-terlambat-text)",
        }}
        role="alert"
      >
        <div className="flex items-start sm:items-center gap-3">
          <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-1 sm:mt-0" />
          <p className="text-[14px]">
            <span className="font-bold">Mode baca saja (read-only)</span> — Anda tetap dapat melihat dan mengekspor data, tetapi perubahan tagihan dihentikan sementara. Data tersimpan 90 hari sejak{" "}
            <span className="tabular-nums" suppressHydrationWarning>
              {formatDateID(account.readOnlySince ?? "2026-12-03")}
            </span>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSubscriptionModalOpen(true)}
          className="kosly-btn-outline-sm shrink-0 self-start sm:self-auto"
        >
          Perpanjang sekarang
        </button>
      </div>
    );
  }

  // Default: trial
  return (
    <div
      className="rounded-[12px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      style={{
        backgroundColor: "var(--brand-accent)",
        borderColor: "var(--status-jatuh-tempo-border)",
        color: "var(--brand-accent-text)",
      }}
      role="status"
    >
      <div className="flex items-start sm:items-center gap-3">
        <ClockIcon className="w-4 h-4 shrink-0 mt-1 sm:mt-0" />
        <p className="text-[14px]">
          <span className="font-bold">Masa trial tersisa <span suppressHydrationWarning>{trialDaysLeft}</span> hari</span>{" "}
          (berakhir <span suppressHydrationWarning>{formatDateID(expiresAt)}</span>). Semua fitur aktif, lanjutkan berlangganan dengan paket mulai dari Rp79.000/bulan.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setSubscriptionModalOpen(true)}
        className="kosly-btn-outline-sm shrink-0 self-start sm:self-auto"
      >
        Perpanjang langganan
      </button>
    </div>
  );
}
