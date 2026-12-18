import React from "react";

export type BadgeVariant =
  | "lunas"
  | "jatuh_tempo"
  | "terlambat"
  | "kosong"
  | "perawatan";

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
}

const VARIANT_STYLES: Record<
  BadgeVariant,
  { bg: string; text: string; border: string; dot: string }
> = {
  lunas: {
    bg: "var(--status-lunas-bg)",
    text: "var(--status-lunas-text)",
    border: "var(--status-lunas-border)",
    dot: "var(--status-lunas-text)",
  },
  jatuh_tempo: {
    bg: "var(--status-jatuh-tempo-bg)",
    text: "var(--status-jatuh-tempo-text)",
    border: "var(--status-jatuh-tempo-border)",
    dot: "var(--status-jatuh-tempo-text)",
  },
  terlambat: {
    bg: "var(--status-terlambat-bg)",
    text: "var(--status-terlambat-text)",
    border: "var(--status-terlambat-border)",
    dot: "var(--status-terlambat-text)",
  },
  kosong: {
    bg: "var(--status-kosong-bg)",
    text: "var(--status-kosong-text)",
    border: "var(--status-kosong-border)",
    dot: "var(--status-kosong-text)",
  },
  perawatan: {
    bg: "var(--status-perawatan-bg)",
    text: "var(--status-perawatan-text)",
    border: "var(--status-perawatan-border)",
    dot: "var(--status-perawatan-text)",
  },
};

/**
 * Semantic status badge strictly separated from brand colors,
 * always pairing color with descriptive text per PRD Section 16.
 */
export function StatusBadge({ variant, label }: StatusBadgeProps) {
  const styles = VARIANT_STYLES[variant];
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] text-[13px] font-semibold leading-none whitespace-nowrap"
      style={{
        backgroundColor: styles.bg,
        color: styles.text,
        border: `1px solid ${styles.border}`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: styles.dot }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
