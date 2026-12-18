"use client";

import React, { useState } from "react";
import { KoslyLogo } from "@/components/KoslyLogo";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import {
  ShieldIcon,
  UsersIcon,
  WalletIcon,
  SettingsIcon,
  MessageSquareIcon,
  MoonIcon,
  SunIcon,
  LogOutIcon,
  XIcon,
} from "@/components/Icons";

interface AdminSidebarProps {
  activeTab: "overview" | "owners" | "payments" | "feedback" | "pengaturan";
  setActiveTab: (tab: "overview" | "owners" | "payments" | "feedback" | "pengaturan") => void;
  adminUser: any;
  darkMode: boolean;
  toggleTheme: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  ownersCount: number;
  paymentsCount: number;
  feedbackCount: number;
}

export function AdminSidebar({
  activeTab,
  setActiveTab,
  adminUser,
  darkMode,
  toggleTheme,
  onLogout,
  mobileOpen,
  setMobileOpen,
  ownersCount,
  paymentsCount,
  feedbackCount,
}: AdminSidebarProps) {
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const navItems = [
    {
      id: "overview" as const,
      label: "Ringkasan",
      icon: ShieldIcon,
      count: null,
    },
    {
      id: "owners" as const,
      label: "Pemilik Kos",
      icon: UsersIcon,
      count: ownersCount,
    },
    {
      id: "payments" as const,
      label: "Riwayat Pembayaran",
      icon: WalletIcon,
      count: paymentsCount,
    },
    {
      id: "feedback" as const,
      label: "Masukan & Komplain",
      icon: MessageSquareIcon,
      count: feedbackCount,
    },
    {
      id: "pengaturan" as const,
      label: "Pengaturan",
      icon: SettingsIcon,
      count: null,
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <KoslyLogo compact={false} />
          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-md">
            Admin
          </span>
        </div>

        {/* Mobile close button */}
        {mobileOpen && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup menu"
          >
            <XIcon className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 mb-2">
          Menu Utama
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60"
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-slate-500 dark:text-slate-400"}`} />
                <span>{item.label}</span>
              </div>
              {item.count !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive
                      ? "bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
        {adminUser && (
          <div className="flex items-center gap-3 px-2 py-1.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
            {adminUser.image ? (
              <img
                src={adminUser.image}
                alt={adminUser.name || "Admin"}
                className="w-8 h-8 rounded-lg object-cover shrink-0 border border-emerald-500/30"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                {(adminUser.name || "A").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                {adminUser.name || "Super Admin"}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {adminUser.email}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
            aria-label="Ganti tema warna"
          >
            {darkMode ? (
              <>
                <SunIcon className="w-4 h-4 text-amber-400" />
                <span>Terang</span>
              </>
            ) : (
              <>
                <MoonIcon className="w-4 h-4 text-slate-600" />
                <span>Gelap</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 text-xs font-bold border border-red-200 dark:border-red-900 cursor-pointer transition-colors"
            title="Keluar / Logout"
          >
            <LogOutIcon className="w-4 h-4" />
            <span className="sr-only">Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 w-72 max-w-full z-50 shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      <ConfirmModal
        open={logoutConfirmOpen}
        title="Konfirmasi Keluar Admin"
        message="Apakah Anda yakin ingin keluar dari sesi Super Admin Kosly?"
        confirmText="Keluar Admin"
        tone="danger"
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          onLogout();
        }}
      />
    </>
  );
}
