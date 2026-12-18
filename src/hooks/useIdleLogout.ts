"use client";

import { useEffect, useRef } from "react";
import { signOut } from "@/lib/auth-client";

export const IDLE_TIMEOUT_MS = 90 * 60 * 1000; // 90 minutes (1.5 hours)
const LAST_ACTIVITY_KEY = "kosly_last_activity_at";
const LOGOUT_SYNC_KEY = "kosly_idle_logout_at";
const ACTIVITY_WRITE_THROTTLE_MS = 5_000;
const CHECK_INTERVAL_MS = 30_000;

interface UseIdleLogoutOptions {
  enabled: boolean;
}

/**
 * Tracks user activity (pointerdown, keydown, scroll) across tabs via localStorage.
 * Automatically signs out and redirects to /masuk?expired=1 when idle >= IDLE_TIMEOUT_MS.
 */
export function useIdleLogout({ enabled }: UseIdleLogoutOptions) {
  const loggingOutRef = useRef(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    loggingOutRef.current = false;

    const performLogout = async (broadcast = true) => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      try {
        if (broadcast) {
          localStorage.setItem(LOGOUT_SYNC_KEY, String(Date.now()));
        }
        localStorage.removeItem(LAST_ACTIVITY_KEY);
      } catch {
        // ignore storage errors
      }
      try {
        await signOut();
      } catch {
        // ignore signOut errors and still redirect
      }
      if (!window.location.pathname.startsWith("/masuk")) {
        window.location.href = "/masuk?expired=1";
      }
    };

    const readLastActivity = (): number => {
      try {
        const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
        const parsed = raw ? Number(raw) : NaN;
        return Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
      } catch {
        return Date.now();
      }
    };

    let lastWrittenAt = 0;
    const recordActivity = (force = false) => {
      const now = Date.now();
      if (!force && now - lastWrittenAt < ACTIVITY_WRITE_THROTTLE_MS) return;
      lastWrittenAt = now;
      try {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      } catch {
        // ignore storage errors
      }
    };

    // Check immediately in case tab was restored after long inactivity
    const initialLast = (() => {
      try {
        const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
        return raw ? Number(raw) : 0;
      } catch {
        return 0;
      }
    })();

    if (initialLast > 0 && Date.now() - initialLast >= IDLE_TIMEOUT_MS) {
      void performLogout(true);
      return;
    }

    recordActivity(true);

    const checkIdle = () => {
      const last = readLastActivity();
      if (Date.now() - last >= IDLE_TIMEOUT_MS) {
        void performLogout(true);
      }
    };

    const onActivity = () => recordActivity(false);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkIdle();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === LOGOUT_SYNC_KEY && e.newValue) {
        void performLogout(false);
      }
    };

    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("scroll", onActivity, { passive: true });
    window.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);
    window.addEventListener("storage", onStorage);

    const intervalId = window.setInterval(checkIdle, CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("scroll", onActivity);
      window.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(intervalId);
    };
  }, [enabled]);
}
