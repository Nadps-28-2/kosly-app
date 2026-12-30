"use client";

import React from "react";

export default function DaftarError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[var(--bg-subtle)] flex items-center justify-center px-4">
      <div className="kosly-surface w-full max-w-md p-6 text-center space-y-4">
        <h1 className="text-xl font-bold">Halaman daftar belum siap</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          {error.message || "Terjadi kesalahan saat memuat halaman daftar."}
        </p>
        <button type="button" onClick={reset} className="kosly-btn-primary">
          Coba lagi
        </button>
      </div>
    </div>
  );
}
