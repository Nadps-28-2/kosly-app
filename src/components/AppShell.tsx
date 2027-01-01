"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
import { InteractiveWalkthrough } from "@/components/InteractiveWalkthrough";
import { PageSkeleton } from "@/components/Skeleton";
import { fetchSessionRole } from "@/lib/session-role";
import { VERCEL_CHECKPOINT_MESSAGE } from "@/lib/vercel-checkpoint";
import type { InteractiveWalkthroughStep } from "@/components/InteractiveWalkthrough";

type TourStatus = "in_progress" | "completed" | "skipped";
type TourStepKey =
  | "navigate-settings"
  | "due-mode-options"
  | "due-mode-save"
  | "add-room"
  | "add-tenant"
  | "navigate-invoices"
  | "check-invoice";
interface TourSessionState {
  userId: string;
  status: TourStatus;
}

const TOUR_VERSION = "3";

const TOUR_STEPS: Record<TourStepKey, InteractiveWalkthroughStep> = {
  "navigate-settings": {
    key: "navigate-settings",
    title: "Atur sistem jatuh tempo",
    description: "Buka Pengaturan Kos. Pilihan sistem tanggal jatuh tempo bisa diubah kapan saja.",
    targetKeys: ["nav-settings"],
    secondaryActionLabel: "Buka Pengaturan",
  },
  "due-mode-options": {
    key: "due-mode-options",
    title: "Pilih sistem tanggal jatuh tempo",
    description: "Pilih salah satu dari 2 opsi. Pengaturan ini bisa diubah kapan saja.",
    targetKeys: ["due-mode-options"],
    secondaryActionLabel: "Lanjut ke Simpan",
  },
  "due-mode-save": {
    key: "due-mode-save",
    title: "Simpan pengaturan jatuh tempo",
    description: "Simpan pilihan Anda. Sistem tanggal jatuh tempo tetap bisa diubah kapan saja.",
    targetKeys: ["due-mode-save"],
    secondaryActionLabel: "Lanjut ke Kamar",
  },
  "add-room": {
    key: "add-room",
    title: "Tambahkan kamar pertama",
    description: "Isi detail kamar, lalu simpan. Panduan akan lanjut setelah kamar berhasil tersimpan.",
    targetKeys: ["save-room", "add-room"],
  },
  "add-tenant": {
    key: "add-tenant",
    title: "Tambahkan penghuni pertama",
    description: "Pilih kamar kosong, isi data penghuni, lalu simpan. Tagihan awal dapat dibuat otomatis.",
    targetKeys: ["save-tenant", "add-tenant"],
  },
  "navigate-invoices": {
    key: "navigate-invoices",
    title: "Lanjut ke Tagihan & Kwitansi",
    description: "Buka Tagihan & Kwitansi untuk memeriksa tagihan pertama.",
    targetKeys: ["nav-invoices"],
    secondaryActionLabel: "Buka Tagihan",
  },
  "check-invoice": {
    key: "check-invoice",
    title: "Periksa tagihan pertama",
    description: "Periksa tagihan pertama, lalu tandai panduan selesai. Pengaturan tanggal jatuh tempo bisa diubah kapan saja.",
    targetKeys: ["first-invoice-row", "save-first-invoice", "create-first-invoice"],
    secondaryActionLabel: "Tandai selesai",
  },
};
const TOUR_STEP_NUMBER: Record<TourStepKey, number> = {
  "navigate-settings": 1,
  "due-mode-options": 1,
  "due-mode-save": 1,
  "add-room": 2,
  "add-tenant": 3,
  "navigate-invoices": 4,
  "check-invoice": 4,
};
const TOUR_TOTAL_STEPS = 4;

function isTourStepKey(value: string | null): value is TourStepKey {
  return value !== null && Object.prototype.hasOwnProperty.call(TOUR_STEPS, value);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = isAuthPagePath(pathname);
  const isAdminPage = pathname.startsWith("/admin");

  const kosly = useKosly() || {
    theme: "light",
    toggleTheme: () => {},
    account: { namaPemilik: "", noWa: "" },
    property: { namaKos: "" },
    rooms: [],
    tenants: [],
    isDataLoading: false,
    dataLoadError: null,
    onboarding: { dismissed: true },
    dismissOnboarding: async () => {},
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
    tenants,
    isDataLoading,
    dataLoadError,
    onboarding,
    dismissOnboarding,
    managedInvoiceViews,
    maintenanceNotes,
    toast,
    dismissToast,
    signOut,
  } = kosly;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { data: session, isPending: sessionLoading } = useSession();
  const sessionUserId =
    typeof session?.user?.id === "string" ? session.user.id : null;
  const [isAdminSession, setIsAdminSession] = useState<boolean | null>(null);
  const [sessionRoleCheckpoint, setSessionRoleCheckpoint] = useState(false);
  const [cachedAdminSession, setCachedAdminSession] = useState<boolean | null>(null);
  const [activeRole, setActiveRole] = useState("Pemilik");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tourSession, setTourSession] = useState<TourSessionState | null>(null);
  const [tourStep, setTourStep] = useState<TourStepKey>("navigate-settings");
  const initializedTourUser = useRef<string | null>(null);
  const tourStatus = tourSession?.status ?? null;
  const tourStatusStorageKey = sessionUserId
    ? `onboarding_tour_status_${sessionUserId}`
    : null;
  const tourStepStorageKey = sessionUserId
    ? `onboarding_tour_step_${sessionUserId}`
    : null;
  const tourVersionStorageKey = sessionUserId
    ? `onboarding_tour_version_${sessionUserId}`
    : null;
  const activeTenantCount = tenants.filter((tenant) => !tenant.tglKeluar).length;

  useEffect(() => {
    try {
      setSidebarCollapsed(localStorage.getItem("kosly_sidebar_collapsed") === "true");
      const cached = localStorage.getItem("kosly_admin_session");
      setCachedAdminSession(cached === "true" ? true : cached === "false" ? false : null);
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem("kosly_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (sessionLoading || isAuthPage || isAdminPage) return;
    if (!sessionUserId) {
      setIsAdminSession(false);
      return;
    }

    let cancelled = false;
    fetchSessionRole()
      .then(({ checkpoint, json }) => {
        if (cancelled) return;
        if (checkpoint) {
          setSessionRoleCheckpoint(true);
          return;
        }
        const isAdmin = Boolean(json.success && json.user?.isAdmin);
        setIsAdminSession(isAdmin);
        try {
          localStorage.setItem("kosly_admin_session", String(isAdmin));
        } catch {}
        setCachedAdminSession(isAdmin);
        const rawRole = json.user?.role;
        setActiveRole(rawRole === "penjaga" ? "Penjaga" : rawRole === "pengelola_admin" || rawRole === "admin" ? "Admin" : "Pemilik");
        if (isAdmin) router.replace("/admin");
      })
      .catch(() => {
        if (!cancelled) setIsAdminSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdminPage, isAuthPage, router, sessionLoading, sessionUserId]);

  useEffect(() => {
    const refreshRole = () => {
      fetchSessionRole(true)
        .then(({ checkpoint, json }) => {
          if (checkpoint) {
            setSessionRoleCheckpoint(true);
            return;
          }
          const rawRole = json.user?.role;
          setActiveRole(rawRole === "penjaga" ? "Penjaga" : rawRole === "pengelola_admin" || rawRole === "admin" ? "Admin" : "Pemilik");
        })
        .catch(() => {});
    };
    window.addEventListener("kosly:role-changed", refreshRole);
    return () => window.removeEventListener("kosly:role-changed", refreshRole);
  }, []);

  useEffect(() => {
    if (sessionLoading || isDataLoading || isAdminSession !== false) return;
    if (!sessionUserId) {
      initializedTourUser.current = null;
      return;
    }
    if (isAuthPage || isAdminPage || initializedTourUser.current === sessionUserId) return;

    initializedTourUser.current = sessionUserId;
    let savedStatus: string | null = null;
    let savedStep: string | null = null;
    let savedVersion: string | null = null;
    try {
      savedStatus = tourStatusStorageKey
        ? localStorage.getItem(tourStatusStorageKey)
        : null;
      savedStep = tourStepStorageKey
        ? localStorage.getItem(tourStepStorageKey)
        : null;
      savedVersion = tourVersionStorageKey
        ? localStorage.getItem(tourVersionStorageKey)
        : null;
    } catch {}

    if (savedStatus === "completed" || savedStatus === "skipped") {
      setTourSession({ userId: sessionUserId, status: savedStatus });
      return;
    }
    if (onboarding.dismissed) {
      try {
        if (tourStatusStorageKey) {
          localStorage.setItem(tourStatusStorageKey, "skipped");
        }
      } catch {}
      setTourSession({ userId: sessionUserId, status: "skipped" });
      return;
    }

    let nextStep: TourStepKey;
    if (
      savedStatus === "in_progress" &&
      savedVersion !== TOUR_VERSION
    ) {
      nextStep = "navigate-settings";
    } else if (isTourStepKey(savedStep)) {
      nextStep = savedStep;
    } else {
      nextStep = "navigate-settings";
    }

    if (nextStep === "add-room" && rooms.length > 0) {
      nextStep = activeTenantCount > 0 ? "navigate-invoices" : "add-tenant";
    } else if (nextStep === "add-tenant" && activeTenantCount > 0) {
      nextStep = "navigate-invoices";
    }

    try {
      if (tourStatusStorageKey) {
        localStorage.setItem(tourStatusStorageKey, "in_progress");
      }
      if (tourStepStorageKey) localStorage.setItem(tourStepStorageKey, nextStep);
      if (tourVersionStorageKey) {
        localStorage.setItem(tourVersionStorageKey, TOUR_VERSION);
      }
    } catch {}
    setTourStep(nextStep);
    setTourSession({ userId: sessionUserId, status: "in_progress" });
  }, [
    activeTenantCount,
    isAdminPage,
    isAuthPage,
    isAdminSession,
    isDataLoading,
    onboarding.dismissed,
    pathname,
    rooms,
    sessionLoading,
    sessionUserId,
    tenants,
    tourStatusStorageKey,
    tourStepStorageKey,
    tourVersionStorageKey,
  ]);

  const persistTourStep = useCallback(
    (nextStep: TourStepKey) => {
      setTourStep(nextStep);
      try {
        if (tourStepStorageKey) localStorage.setItem(tourStepStorageKey, nextStep);
      } catch {}
    },
    [tourStepStorageKey]
  );

  const effectiveTourStep: TourStepKey =
    tourStatus === "in_progress" && tourStep === "add-room" && rooms.length > 0
      ? activeTenantCount > 0
          ? "navigate-invoices"
        : "add-tenant"
      : tourStatus === "in_progress" &&
          tourStep === "add-tenant" &&
          activeTenantCount > 0
          ? "navigate-invoices"
        : tourStep;

  useEffect(() => {
    if (tourStatus !== "in_progress" || effectiveTourStep === tourStep) return;
    try {
      if (tourStepStorageKey) {
        localStorage.setItem(tourStepStorageKey, effectiveTourStep);
      }
    } catch {}
  }, [effectiveTourStep, tourStatus, tourStep, tourStepStorageKey]);

  const finishTour = useCallback(
    (status: "completed" | "skipped") => {
      if (!sessionUserId) return;
      if (
        status === "skipped" &&
        (effectiveTourStep === "due-mode-options" || effectiveTourStep === "due-mode-save")
      ) {
        const saveButton = document.querySelector<HTMLButtonElement>(
          'button[data-tour="due-mode-save"]'
        );
        if (saveButton) {
          window.setTimeout(() => saveButton.click(), 0);
        }
      }
      setTourSession({ userId: sessionUserId, status });
      try {
        if (tourStatusStorageKey) localStorage.setItem(tourStatusStorageKey, status);
      } catch {}
      void dismissOnboarding();
    },
    [dismissOnboarding, effectiveTourStep, sessionUserId, tourStatusStorageKey]
  );

  const handleTourTargetAction = useCallback(
    (targetKey: string) => {
      if (
        tourStatus === "in_progress" &&
        effectiveTourStep === "navigate-settings" &&
        targetKey === "nav-settings"
      ) {
        persistTourStep("due-mode-options");
      }
      if (
        tourStatus === "in_progress" &&
        effectiveTourStep === "navigate-invoices" &&
        targetKey === "nav-invoices"
      ) {
        persistTourStep("check-invoice");
      }
    },
    [effectiveTourStep, persistTourStep, tourStatus]
  );

  useEffect(() => {
    if (tourStatus !== "in_progress") return;
    const handleInvoicePaid = () => {
      if (effectiveTourStep === "check-invoice") finishTour("completed");
    };
    const handleDueSettingsSaved = () => {
      if (effectiveTourStep === "due-mode-save") persistTourStep("add-room");
    };
    const handleRoomSaved = () => {
      if (effectiveTourStep === "add-room") persistTourStep("add-tenant");
    };
    const handleTenantSaved = () => {
      if (effectiveTourStep === "add-tenant") persistTourStep("navigate-invoices");
    };
    window.addEventListener("kosly:onboarding-due-settings-saved", handleDueSettingsSaved);
    window.addEventListener("kosly:onboarding-room-saved", handleRoomSaved);
    window.addEventListener("kosly:onboarding-tenant-saved", handleTenantSaved);
    window.addEventListener("kosly:onboarding-invoice-paid", handleInvoicePaid);
    return () => {
      window.removeEventListener("kosly:onboarding-due-settings-saved", handleDueSettingsSaved);
      window.removeEventListener("kosly:onboarding-room-saved", handleRoomSaved);
      window.removeEventListener("kosly:onboarding-tenant-saved", handleTenantSaved);
      window.removeEventListener("kosly:onboarding-invoice-paid", handleInvoicePaid);
    };
  }, [effectiveTourStep, finishTour, persistTourStep, tourStatus]);

  useEffect(() => {
    if (tourStatus !== "in_progress" || isAuthPage || isAdminPage) return;
    const requiredPath =
      effectiveTourStep === "navigate-settings" ||
      effectiveTourStep === "due-mode-options" ||
      effectiveTourStep === "due-mode-save"
        ? "/pengaturan"
        : effectiveTourStep === "add-room" || effectiveTourStep === "add-tenant"
          ? "/kamar"
          : "/tagihan";
    if (pathname !== requiredPath) router.replace(requiredPath);
  }, [effectiveTourStep, isAdminPage, isAuthPage, pathname, router, tourStatus]);

  const handleTourSecondaryAction = useCallback(() => {
    if (effectiveTourStep === "navigate-settings") {
      persistTourStep("due-mode-options");
      router.push("/pengaturan");
    } else if (effectiveTourStep === "due-mode-options") {
      persistTourStep("due-mode-save");
    } else if (effectiveTourStep === "due-mode-save") {
      const saveButton = document.querySelector<HTMLButtonElement>(
        'button[data-tour="due-mode-save"]'
      );
      if (saveButton) {
        saveButton.click();
      }
    } else if (effectiveTourStep === "navigate-invoices") {
      persistTourStep("check-invoice");
      router.push("/tagihan");
    } else if (effectiveTourStep === "check-invoice") {
      finishTour("completed");
    }
  }, [effectiveTourStep, finishTour, persistTourStep, router]);

  const isTourActive =
    tourSession?.userId === sessionUserId &&
    tourStatus === "in_progress" &&
    !sessionLoading &&
    Boolean(session?.user) &&
    !isAuthPage &&
    !isAdminPage;
  const settingsMenuTourActive =
    isTourActive && effectiveTourStep === "navigate-settings";
  const currentTourStep = TOUR_STEPS[effectiveTourStep];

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

  const checkpointDataError =
    typeof dataLoadError === "string" &&
    dataLoadError.includes(VERCEL_CHECKPOINT_MESSAGE);
  if (sessionRoleCheckpoint || checkpointDataError) {
    return (
      <div className="min-h-screen bg-[var(--bg-subtle)] flex items-center justify-center px-4">
        <div className="kosly-surface w-full max-w-md p-6 text-center space-y-4">
          <h1 className="text-xl font-bold">Akses keamanan diblokir</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            {VERCEL_CHECKPOINT_MESSAGE}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="kosly-btn-primary"
          >
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  if (
    !isAuthPage &&
    !isAdminPage &&
    (isAdminSession === true ||
      (sessionUserId && isAdminSession === null && cachedAdminSession !== false))
  ) {
    return (
      <div className="min-h-screen bg-[var(--bg-subtle)] px-4 py-8">
        <div className="mx-auto max-w-6xl">
          <PageSkeleton variant="cards" />
        </div>
      </div>
    );
  }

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
      {isTourActive && (
        <InteractiveWalkthrough
          key={effectiveTourStep}
          open={isTourActive}
          step={currentTourStep}
          stepNumber={TOUR_STEP_NUMBER[effectiveTourStep]}
          totalSteps={TOUR_TOTAL_STEPS}
          refreshKey={pathname}
          onTargetAction={handleTourTargetAction}
          onSecondaryAction={handleTourSecondaryAction}
          onSkip={() => finishTour("skipped")}
          onComplete={() => finishTour("completed")}
        />
      )}

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:shrink-0 lg:flex-col lg:justify-between border-r no-print lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarCollapsed ? "lg:w-20" : "lg:w-64"
        }`}
        style={{
          backgroundColor: "var(--bg-page)",
          borderColor: "var(--border-color)",
        }}
      >
        <div>
          <div className={`pt-4 pb-3 ${sidebarCollapsed ? "px-3 flex flex-col items-center gap-2" : "px-6 flex items-center justify-between gap-2"}`}>
            <Link href="/" className="inline-flex items-center justify-center no-underline" aria-label="Beranda Kosly">
              {sidebarCollapsed ? (
                <span className="w-11 h-11 rounded-xl bg-[var(--brand-soft)] text-[var(--brand-secondary)] inline-flex items-center justify-center text-xl font-extrabold">
                  K
                </span>
              ) : (
                <KoslyLogo />
              )}
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              className="min-w-[44px] min-h-[44px] rounded-[10px] border inline-flex items-center justify-center cursor-pointer"
              style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
              aria-label={sidebarCollapsed ? "Buka sidebar" : "Ciutkan sidebar"}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? "Buka sidebar" : "Ciutkan sidebar"}
            >
              <span aria-hidden="true" className="text-xl font-bold">
                {sidebarCollapsed ? "›" : "‹"}
              </span>
            </button>
          </div>
          {!sidebarCollapsed && (
            <p className="px-6 text-[13px] pb-4" style={{ color: "var(--text-muted)" }}>
              Kelola kos tanpa buku catatan.
            </p>
          )}

          {!sidebarCollapsed && <div className="px-4 pb-4">
            <div className="kosly-card p-3.5">
              <p className="text-[14px] font-bold truncate">{property.namaKos}</p>
              <p className="text-[13px] mt-0.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
                {occupiedCount} dari {rooms.length} kamar terisi
              </p>
            </div>
          </div>}

          <nav className="px-3 space-y-1" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActiveRoute(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  data-tour={
                    item.href === "/kamar"
                      ? "nav-rooms"
                      : item.href === "/tagihan"
                        ? "nav-invoices"
                        : item.href === "/pengaturan"
                          ? "nav-settings"
                          : undefined
                  }
                  className={`flex items-center gap-2 min-h-[44px] py-2.5 rounded-[10px] text-[14px] font-semibold no-underline border transition-colors ${
                    sidebarCollapsed ? "justify-center px-0" : "justify-between px-3"
                  }`}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-label={sidebarCollapsed ? item.label : undefined}
                  style={{
                    backgroundColor: active ? "var(--brand-soft)" : "transparent",
                    borderColor: active ? "var(--border-color)" : "transparent",
                    color: active ? "var(--brand-secondary)" : "var(--text-primary)",
                  }}
                >
                  <span className={`flex items-center min-w-0 ${sidebarCollapsed ? "justify-center" : "gap-3"}`}>
                    <Icon className="w-5 h-5 shrink-0" />
                    <span
                      className={`grid transition-[grid-template-columns,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        sidebarCollapsed
                          ? "grid-cols-[0fr] opacity-0 -translate-x-1"
                          : "grid-cols-[1fr] opacity-100 translate-x-0"
                      }`}
                    >
                      <span className="overflow-hidden whitespace-nowrap">{item.label}</span>
                    </span>
                  </span>
                  {!sidebarCollapsed && item.badge && (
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
            className={`kosly-btn-outline w-full ${sidebarCollapsed ? "min-h-[44px] px-0 justify-center" : "justify-between"}`}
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
              {!sidebarCollapsed && <span>{theme === "light" ? "Mode Gelap" : "Mode Terang"}</span>}
            </span>
            {!sidebarCollapsed && <span className="text-[12px] font-normal" style={{ color: "var(--text-muted)" }}>
              {theme === "light" ? "Terang" : "Gelap"}
            </span>}
          </button>

          <div className={`flex items-center gap-2 px-1 ${sidebarCollapsed ? "flex-col" : "justify-between"}`}>
            {!sidebarCollapsed && <div className="min-w-0">
              <p className="text-[14px] font-semibold truncate">{account.namaPemilik}</p>
              <p className="text-[12px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                {activeRole} · {account.noWa}
              </p>
            </div>}
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title="Keluar dari sesi"
              className="min-w-[44px] min-h-[44px] rounded-[8px] border cursor-pointer shrink-0 bg-transparent inline-flex items-center justify-center"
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
          data-tour="nav-invoices"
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
          data-tour="nav-rooms"
          aria-label="Kamar & Penghuni"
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
      {(mobileMenuOpen || settingsMenuTourActive) && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center no-print"
          style={{ backgroundColor: "rgba(4, 52, 44, 0.45)" }}
          role="dialog"
          aria-modal="true"
          aria-label="Menu lainnya"
          data-tour-scope="settings-drawer"
        >
          <div className="kosly-surface max-h-[85dvh] w-full overflow-y-auto rounded-t-[16px] p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-color)" }}>
              <div>
                <p className="text-[16px] font-bold">{property.namaKos}</p>
                <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                  {account.namaPemilik} · {activeRole} · {account.noWa}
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
                data-tour="nav-settings"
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
