import { headers } from "next/headers";

interface RateLimitStore {
  [key: string]: {
    timestamps: number[];
  };
}

const store: RateLimitStore = {};

// Clean up old entries periodically
setInterval(() => {
  const now = Date.now();
  for (const key of Object.keys(store)) {
    store[key].timestamps = store[key].timestamps.filter((t) => now - t < 60000);
    if (store[key].timestamps.length === 0) {
      delete store[key];
    }
  }
}, 60000);

export async function getClientIp(request?: Request): Promise<string> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) {
      const ip = forwarded.split(",")[0].trim();
      if (ip) return ip;
    }
    const realIp = h.get("x-real-ip");
    if (realIp) return realIp.trim();
  } catch {
    // fallback if headers() cannot be awaited outside request context
  }
  return "127.0.0.1";
}

interface RateLimitOptions {
  windowMs?: number; // default 60000ms (1 min)
  maxRequests?: number; // default 30
}

export function checkRateLimit(
  identifier: string,
  options: RateLimitOptions = {}
): { success: boolean; remaining: number; retryAfterSec: number } {
  const windowMs = options.windowMs || 60000;
  const maxRequests = options.maxRequests || 30;
  const now = Date.now();

  if (!store[identifier]) {
    store[identifier] = { timestamps: [] };
  }

  // Filter out timestamps outside the current window
  store[identifier].timestamps = store[identifier].timestamps.filter(
    (t) => now - t < windowMs
  );

  const currentCount = store[identifier].timestamps.length;

  if (currentCount >= maxRequests) {
    const oldestTimestamp = store[identifier].timestamps[0];
    const retryAfterMs = windowMs - (now - oldestTimestamp);
    const retryAfterSec = Math.ceil(retryAfterMs / 1000);
    return {
      success: false,
      remaining: 0,
      retryAfterSec: retryAfterSec > 0 ? retryAfterSec : 1,
    };
  }

  store[identifier].timestamps.push(now);
  return {
    success: true,
    remaining: maxRequests - currentCount - 1,
    retryAfterSec: 0,
  };
}
