import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: typeof window !== "undefined" ? window.location.origin : undefined,
  plugins: [emailOTPClient()],
});
export const { signIn, signUp, useSession, signOut } = authClient;

const AUTH_PAGE_PATHS = ["/masuk", "/daftar"];

export function isAuthPagePath(pathname: string) {
  return AUTH_PAGE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function isAuthPage() {
  return isAuthPagePath(window.location.pathname);
}

export function handleSessionExpired() {
  if (typeof window === "undefined") return;
  if (isAuthPage()) return;
  try {
    localStorage.clear();
  } catch {}
  window.location.href = "/masuk?expired=1";
}

export async function checkSessionAndRedirectIfExpired() {
  if (typeof window === "undefined") return;
  if (isAuthPage()) return;
  try {
    const { data, error } = await authClient.getSession();
    if (error || !data) {
      handleSessionExpired();
    }
  } catch {
    handleSessionExpired();
  }
}

if (typeof window !== "undefined") {
  const originalFetch = window.fetch;
  window.fetch = async (...args) => {
    try {
      const response = await originalFetch(...args);
      if (response.status === 401) {
        const url = String(args[0]);
        if (!url.includes("/api/auth/")) {
          handleSessionExpired();
        }
      }
      return response;
    } catch (err) {
      throw err;
    }
  };

  let lastCheckTime = Date.now();
  const handleVisibilityOrFocus = () => {
    if (!isAuthPage() && document.visibilityState === "visible") {
      const now = Date.now();
      if (now - lastCheckTime > 30_000) {
        lastCheckTime = now;
        checkSessionAndRedirectIfExpired();
      }
    }
  };

  window.addEventListener("visibilitychange", handleVisibilityOrFocus);
  window.addEventListener("focus", handleVisibilityOrFocus);
}
