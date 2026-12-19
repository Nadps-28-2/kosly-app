"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getCurrentWIBPeriod } from "@/lib/format";
import { useKosly } from "@/context/KoslyContext";
import { isAuthPagePath, useSession } from "@/lib/auth-client";
import { useIdleLogout } from "@/hooks/useIdleLogout";
import { KoslyLogo } from "@/components/KoslyLogo";

import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DoorIcon,
  FileSpreadsheetIcon,
  HomeIcon,
  LogOutIcon,
  MenuIcon,
  MoonIcon,
  PrinterIcon,
  ReceiptIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
  WalletIcon,
  WrenchIcon,
  XIcon,
} from "@/components/Icons";
import { SubscriptionPreviewModal } from "@/components/modals/SubscriptionPreviewModal";
import { ConfirmModal } from "@/components/modals/ConfirmModal";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = isAuthPagePath(pathname);
  const isAdminPage = pathname.startsWith("/admin");

  const kosly = useKosly() || {
    theme: "light",
    toggleTheme: () => {},
    account: { namaPemilik: "", noWa: "" },
    property: { namaKos: "" },
    rooms: [],
    managedInvoiceViews: [],
    maintenanceNotes: [],
    toast: null,
    dismissToast: () => {},
    signOut: () => {},
  };

  const {
    theme,
    toggleTheme,
    account,
    property,
    rooms,
    managedInvoiceViews,
    maintenanceNotes,
    toast,
    dismissToast,
    signOut,
  } = kosly;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { data: session, isPending: sessionLoading } = useSession();

  useIdleLogout({
    enabled: !isAuthPage && !sessionLoading && Boolean(session?.user),
    pathname,
  });

  const currentPeriod = getCurrentWIBPeriod();
  const managedUnpaidCount = managedInvoiceViews.filter(
    (inv) => inv.periode === currentPeriod && inv.status !== "LUNAS"
  ).length;
  const occupiedCount = rooms.filter((r) => r.status === "terisi").length;
  const activeMaintenanceCount = maintenanceNotes.filter(
    (m) => m.status !== "selesai"
  ).length;

  const isActiveRoute = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/tagihan") return pathname === "/tagihan";
    return pathname.startsWith(href);
  };

  const navItems = [
    { href: "/", label: "Dashboard", icon: HomeIcon, badge: null },
    {
      href: "/tagihan",
      label: "Tagihan & Kwitansi",
      icon: ReceiptIcon,
      badge: managedUnpaidCount > 0 ? String(managedUnpaidCount) : null,
      badgeTone: "warning" as const,
    },
    {
      href: "/kamar",
      label: "Kamar & Penghuni",
      icon: DoorIcon,
      badge: `${rooms.length}/40`,
      badgeTone: "neutral" as const,
    },
    {
      href: "/perawatan",
      label: "Perawatan",
      icon: WrenchIcon,
      badge:
        activeMaintenanceCount > 0 ? String(activeMaintenanceCount) : null,
      badgeTone: "info" as const,
    },
    {
      href: "/rekap",
      label: "Rekap & Ekspor",
      icon: FileSpreadsheetIcon,
      badge: null,
    },
    {
      href: "/langganan",
      label: "Langganan",
      icon: WalletIcon,
      badge: null,
    },
    {
      href: "/pengaturan",
      label: "Pengaturan",
      icon: SettingsIcon,
      badge: null,
    },
  ];

  // Auth & Admin pages render cleanly without tenant sidebar shell
  if (isAuthPage || isAdminPage) {
    return (
      <>
        {children}
        {toast && (
          <div
            className="fixed bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 kosly-surface p-3.5 flex items-start gap-3 kosly-toast-enter"
            style={{
              borderColor:
                toast.tone === "warning"
                  ? "var(--status-jatuh-tempo-border)"
                  : "var(--brand-secondary)",
            }}
            role="status"
            aria-live="polite"
          >
            <div
              className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--status-lunas-bg)",
                color: "var(--status-lunas-text)",
              }}
            >
              <CheckCircleIcon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold leading-snug">{toast.title}</p>
              {toast.detail && (
                <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissToast}
              className="p-1 rounded-[8px] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Tutup pemberitahuan"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ backgroundColor: "var(--bg-subtle)" }}
    >
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r no-print lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto"
        style={{
          backgroundColor: "var(--bg-page)",
          borderColor: "var(--border-color)",
        }}
      >
        <div>
          <div className="px-6 pt-6 pb-4">
            <Link href="/" className="inline-block no-underline" aria-label="Beranda Kosly">
              <KoslyLogo />
            </Link>
            <p className="text-[13px] mt-2" style={{ color: "var(--text-muted)" }}>
              Kelola kos tanpa buku catatan.
            </p>
          </div>

          <div className="px-4 pb-4">
            <div className="kosly-card p-3.5">
              <p className="text-[14px] font-bold truncate">{property.namaKos}</p>
              <p className="text-[13px] mt-0.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
                {occupiedCount} dari {rooms.length} kamar terisi
              </p>
            </div>
          </div>

          <nav className="px-3 space-y-1" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActiveRoute(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] text-[14px] font-semibold no-underline border transition-colors"
                  style={{
                    backgroundColor: active ? "var(--brand-soft)" : "transparent",
                    borderColor: active ? "var(--border-color)" : "transparent",
                    color: active ? "var(--brand-secondary)" : "var(--text-primary)",
                  }}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className="px-2 py-0.5 rounded-[8px] text-[11px] font-bold tabular-nums shrink-0"
                      style={{
                        backgroundColor:
                          item.badgeTone === "warning"
                            ? "var(--status-jatuh-tempo-bg)"
                            : item.badgeTone === "info"
                              ? "var(--status-perawatan-bg)"
                              : "var(--bg-card)",
                        color:
                          item.badgeTone === "warning"
                            ? "var(--status-jatuh-tempo-text)"
                            : item.badgeTone === "info"
                              ? "var(--status-perawatan-text)"
                              : "var(--text-muted)",
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}


          </nav>
        </div>

        <div className="p-4 space-y-3 border-t" style={{ borderColor: "var(--border-color)" }}>
          <button
            type="button"
            onClick={toggleTheme}
            className="kosly-btn-outline w-full justify-between"
            aria-label={
              theme === "light"
                ? "Ubah ke tampilan mode gelap"
                : "Ubah ke tampilan mode terang"
            }
          >
            <span className="flex items-center gap-2">
              {theme === "light" ? (
                <MoonIcon className="w-4 h-4" />
              ) : (
                <SunIcon className="w-4 h-4" />
              )}
              <span>{theme === "light" ? "Mode Gelap" : "Mode Terang"}</span>
            </span>
            <span className="text-[12px] font-normal" style={{ color: "var(--text-muted)" }}>
              {theme === "light" ? "Terang" : "Gelap"}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold truncate">{account.namaPemilik}</p>
              <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                Pemilik · {account.noWa}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title="Keluar dari sesi"
              className="p-2 rounded-[8px] border cursor-pointer shrink-0 bg-transparent"
              style={{
                borderColor: "var(--border-color)",
                color: "var(--text-muted)",
              }}
              aria-label="Keluar dari sesi"
            >
              <LogOutIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="lg:hidden sticky top-0 z-30 border-b px-4 h-16 flex items-center justify-between gap-3 no-print"
        style={{
          backgroundColor: "var(--bg-page)",
          borderColor: "var(--border-color)",
        }}
      >
        <Link href="/" className="inline-flex items-center no-underline" aria-label="Beranda Kosly">
          <KoslyLogo />
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="kosly-btn-outline-sm"
            aria-label={
              theme === "light"
                ? "Ganti ke tampilan gelap"
                : "Ganti ke tampilan terang"
            }
          >
            {theme === "light" ? (
              <>
                <MoonIcon className="w-4 h-4" />
                <span>Gelap</span>
              </>
            ) : (
              <>
                <SunIcon className="w-4 h-4" />
                <span>Terang</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-4 h-16 no-print"
        style={{
          backgroundColor: "var(--bg-page)",
          borderColor: "var(--border-color)",
        }}
        aria-label="Navigasi seluler"
      >
        <Link
          href="/"
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold no-underline px-1 min-w-0"
          style={{
            color: isActiveRoute("/") ? "var(--brand-secondary)" : "var(--text-muted)",
          }}
        >
          <HomeIcon className="w-5 h-5 shrink-0" />
          <span className="truncate">Ringkasan</span>
        </Link>

        <Link
          href="/tagihan"
          prefetch={false}
          className="relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold no-underline px-1 min-w-0"
          style={{
            color: isActiveRoute("/tagihan") ? "var(--brand-secondary)" : "var(--text-muted)",
          }}
        >
          <div className="relative shrink-0">
            <ReceiptIcon className="w-5 h-5" />
            {managedUnpaidCount > 0 && (
              <span
                className="absolute -top-1.5 -right-2.5 px-1.5 rounded-full text-[10px] font-bold leading-4 tabular-nums"
                style={{
                  backgroundColor: "var(--status-jatuh-tempo-bg)",
                  color: "var(--status-jatuh-tempo-text)",
                  border: "1px solid var(--status-jatuh-tempo-border)",
                }}
              >
                {managedUnpaidCount}
              </span>
            )}
          </div>
          <span className="truncate">Tagihan</span>
        </Link>

        <Link
          href="/kamar"
          prefetch={false}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold no-underline px-1 min-w-0"
          style={{
            color: isActiveRoute("/kamar") ? "var(--brand-secondary)" : "var(--text-muted)",
          }}
        >
          <DoorIcon className="w-5 h-5 shrink-0" />
          <span className="truncate">Kamar</span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer bg-transparent border-0 px-1 min-w-0"
          style={{
            color:
              isActiveRoute("/perawatan") ||
              isActiveRoute("/rekap") ||
              isActiveRoute("/langganan") ||
              isActiveRoute("/pengaturan") ||
              isActiveRoute("/admin")
                ? "var(--brand-secondary)"
                : "var(--text-muted)",
          }}
        >
          <MenuIcon className="w-5 h-5 shrink-0" />
          <span className="truncate">Lainnya</span>
        </button>
      </nav>

      {/* Mobile More Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center no-print"
          style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-label="Menu lainnya"
        >
          <div className="kosly-surface w-full rounded-t-[16px] p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-color)" }}>
              <div>
                <p className="text-[16px] font-bold">{property.namaKos}</p>
                <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  {account.namaPemilik} · {account.noWa}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-[10px] border cursor-pointer"
                style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
                aria-label="Tutup menu"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <Link
                href="/perawatan"
                prefetch={false}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: isActiveRoute("/perawatan")
                    ? "var(--brand-soft)"
                    : "var(--bg-card)",
                  color: "var(--text-primary)",
                }}
              >
                <WrenchIcon className="w-5 h-5" />
                <span>Catatan Perawatan</span>
              </Link>

              <Link
                href="/rekap"
                prefetch={false}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: isActiveRoute("/rekap")
                    ? "var(--brand-soft)"
                    : "var(--bg-card)",
                  color: "var(--text-primary)",
                }}
              >
                <FileSpreadsheetIcon className="w-5 h-5" />
                <span>Rekap & Ekspor (CSV / PDF)</span>
              </Link>

              <Link
                href="/langganan"
                prefetch={false}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: isActiveRoute("/langganan")
                    ? "var(--brand-soft)"
                    : "var(--bg-card)",
                  color: "var(--text-primary)",
                }}
              >
                <WalletIcon className="w-5 h-5" />
                <span>Langganan</span>
              </Link>

              <Link
                href="/pengaturan"
                prefetch={false}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: isActiveRoute("/pengaturan")
                    ? "var(--brand-soft)"
                    : "var(--bg-card)",
                  color: "var(--text-primary)",
                }}
              >
                <SettingsIcon className="w-5 h-5" />
                <span>Pengaturan Kos & Profil</span>
              </Link>



              {session ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                  className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold w-full cursor-pointer text-left"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--status-terlambat-text)",
                  }}
                >
                  <LogOutIcon className="w-5 h-5" />
                  <span>Keluar Sesi (Logout)</span>
                </button>
              ) : (
                <Link
                  href="/masuk"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-3 rounded-[10px] border no-underline text-[15px] font-semibold"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-muted)",
                  }}
                >
                  <LogOutIcon className="w-5 h-5" />
                  <span>Masuk / Daftar</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <SubscriptionPreviewModal />

      {/* Live Action Toast Notification */}
      {toast && (
        <div
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 kosly-surface p-3.5 flex items-start gap-3 kosly-toast-enter no-print"
          style={{
            borderColor:
              toast.tone === "warning"
                ? "var(--status-jatuh-tempo-border)"
                : "var(--brand-secondary)",
          }}
          role="status"
          aria-live="polite"
        >
          <div
            className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor:
                toast.tone === "warning"
                  ? "var(--status-jatuh-tempo-bg)"
                  : "var(--status-lunas-bg)",
              color:
                toast.tone === "warning"
                  ? "var(--status-jatuh-tempo-text)"
                  : "var(--status-lunas-text)",
            }}
          >
            {toast.tone === "warning" ? (
              <AlertTriangleIcon className="w-4 h-4" />
            ) : (
              <CheckCircleIcon className="w-4 h-4" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold leading-snug">{toast.title}</p>
            {toast.detail && (
              <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                {toast.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            className="p-1 rounded-[8px] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Tutup pemberitahuan"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      <ConfirmModal
        open={logoutConfirmOpen}
        title="Konfirmasi Keluar Sesi"
        message="Apakah Anda yakin ingin keluar dari sesi Kosly? Anda perlu masuk kembali untuk mengelola kos."
        confirmText="Keluar Sesi"
        tone="danger"
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          signOut();
        }}
      />
    </div>
  );
}
