"use client";

import React from "react";
import { SearchIcon, XIcon } from "@/components/Icons";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}

/**
 * Proportional flex-based search box that prevents icon/text collision
 * and aligns identically at 44px height with adjacent select filters.
 */
export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = "",
}: SearchInputProps) {
  return (
    <div className={`kosly-search-box ${className}`}>
      <SearchIcon className="w-4 h-4 shrink-0 opacity-65" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[14px]"
        style={{ color: "var(--text-primary)" }}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="w-11 h-11 flex items-center justify-center rounded-[8px] shrink-0 cursor-pointer hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-secondary)]"
          style={{ color: "var(--text-muted)" }}
          aria-label="Bersihkan pencarian"
        >
          <XIcon className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
