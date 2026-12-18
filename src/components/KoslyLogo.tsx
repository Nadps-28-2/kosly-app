"use client";

import React from "react";

interface KoslyLogoProps {
  compact?: boolean;
}

/**
 * Renders the Kosly lockup (minimum width 96px) or icon (minimum 24px)
 * respecting safe padding and dark/light brand colors from PRD Section 16.
 */
export function KoslyLogo({ compact = false }: KoslyLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none" style={{ minWidth: compact ? 28 : 108 }}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M32 8L10 25.5C8.7 26.5 8 28 8 29.7V51C8 53.8 10.2 56 13 56H51C53.8 56 56 53.8 56 51V29.7C56 28 55.3 26.5 54 25.5L32 8Z"
          fill="#0F6E56"
        />
        <path
          d="M22.5 26V47M22.5 37.5L38 26M29.5 32.3L40.5 47"
          stroke="#FFFFFF"
          strokeWidth="4.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="42.5" cy="24" r="3" fill="#1D9E75" />
      </svg>
      {!compact && (
        <span className="text-[24px] font-extrabold tracking-tight leading-none">
          <span style={{ color: "var(--text-primary)" }}>kos</span>
          <span style={{ color: "var(--brand-secondary)" }}>ly</span>
        </span>
      )}
    </div>
  );
}
