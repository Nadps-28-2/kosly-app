"use client";

import { useEffect, useRef } from "react";
import { isAuthPagePath, signOut } from "@/lib/auth-client";

export const IDLE_TIMEOUT_MS = 90 * 60 * 1000; // 90 minutes (1.5 hours)
const LAST_ACTIVITY_KEY = "kosly_last_activity_at";
const LOGOUT_SYNC_KEY = "kosly_idle_logout_at";
const ACTIVITY_WRITE_THROTTLE_MS = 5_000;
const CHECK_INTERVAL_MS = 30_000;
const LOGOUT_SIGNAL_MAX_AGE_MS = CHECK_INTERVAL_MS * 2;

interface UseIdleLogoutOptions {
  enabled: boolean;
  pathname: string;
}

/**
 * Tracks user activity (pointerdown, keydown, scroll) across tabs via localStorage.
 * Automatically signs out and redirects to /masuk?expired=1 when idle >= IDLE_TIMEOUT_MS.
 */
export function useIdleLogout({ enabled, pathname }: UseIdleLogoutOptions) {
  const loggingOutRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!enabled || isAuthPagePath(window.location.pathname)) {
      loggingOutRef.current = false;
      if (isAuthPagePath(pathname)) {
        try {
          localStorage.removeItem(LOGOUT_SYNC_KEY);
          localStorage.removeItem(LAST_ACTIVITY_KEY);
        } catch {
          // ignore storage errors
        }
      }
      return;
    }

    loggingOutRef.current = false;

    const performLogout = async (broadcast = true) => {
      if (loggingOutRef.current || isAuthPagePath(window.location.pathname)) return;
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
      if (!isAuthPagePath(window.location.pathname)) {
        window.location.href = "/masuk?expired=1";
      }
    };

    let lastWrittenAt = 0;
    const recordActivity = (force = false) => {
      const now = Date.now();
      const sinceLastWrite = now - lastWrittenAt;
      if (!force && sinceLastWrite >= 0 && sinceLastWrite < ACTIVITY_WRITE_THROTTLE_MS) return;
      lastWrittenAt = now;
      try {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      } catch {
        // ignore storage errors
      }
    };

    const readLastActivity = (): number => {
      try {
        const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
        const parsed = raw ? Number(raw) : NaN;
        const now = Date.now();
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > now) {
          recordActivity(true);
          return now;
        }
        return parsed;
      } catch {
        return Date.now();
      }
    };

    const initialLast = readLastActivity();
    const initialIdleDuration = Date.now() - initialLast;
    if (
      document.visibilityState === "visible" &&
      Number.isFinite(initialIdleDuration) &&
      initialIdleDuration >= IDLE_TIMEOUT_MS
    ) {
      void performLogout(true);
      return;
    }

    recordActivity(true);

    const checkIdle = () => {
      if (
        document.visibilityState !== "visible" ||
        isAuthPagePath(window.location.pathname)
      ) {
        return;
      }
      const now = Date.now();
      const last = readLastActivity();
      const idleDuration = now - last;
      if (!Number.isFinite(idleDuration) || idleDuration < 0) {
        recordActivity(true);
      } else if (idleDuration >= IDLE_TIMEOUT_MS) {
        void performLogout(true);
      }
    };

    const onActivity = () => recordActivity(false);

    const onVisibilityOrFocus = () => {
      if (!isAuthPagePath(window.location.pathname) && document.visibilityState === "visible") {
        recordActivity(true);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== LOGOUT_SYNC_KEY || !e.newValue || isAuthPagePath(window.location.pathname)) return;

      const logoutAt = Number(e.newValue);
      const age = Date.now() - logoutAt;
      if (
        Number.isFinite(logoutAt) &&
        logoutAt > 0 &&
        age >= 0 &&
        age <= LOGOUT_SIGNAL_MAX_AGE_MS
      ) {
        void performLogout(false);
      } else {
        try {
          if (localStorage.getItem(LOGOUT_SYNC_KEY) === e.newValue) {
            localStorage.removeItem(LOGOUT_SYNC_KEY);
          }
        } catch {
          // ignore storage errors
        }
      }
    };

    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("scroll", onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);
    window.addEventListener("storage", onStorage);

    const intervalId = window.setInterval(checkIdle, CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("scroll", onActivity);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(intervalId);
    };
  }, [enabled, pathname]);
}
