import crypto from "crypto";
import dns from "dns";

if (dns && typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

export interface MidtransSnapOptions {
  orderId: string;
  grossAmount: number;
  expiresAt?: Date;
  customer: {
    namaPemilik: string;
    email: string;
    noWa: string;
  };
  itemDetails?: {
    id: string;
    price: number;
    quantity: number;
    name: string;
  }[];
}

function formatMidtransWibTimestamp(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")} +0700`;
}

export async function createMidtransSnapToken(options: MidtransSnapOptions) {
  const { orderId, grossAmount, customer, itemDetails, expiresAt } = options;
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  const isProduction =
    (process.env.MIDTRANS_IS_PRODUCTION || process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION || "")
      .trim()
      .replace(/^['"]|['"]$/g, "") === "true";
  const snapApiUrl = isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  // If server key is not configured, handle simulation vs production error
  if (!serverKey || serverKey === "your-midtrans-server-key") {
    if (isProduction) {
      throw new Error(
        "MIDTRANS_SERVER_KEY belum dikonfigurasi padahal mode Production aktif (MIDTRANS_IS_PRODUCTION=true). Harap set MIDTRANS_SERVER_KEY yang valid."
      );
    }
    console.warn("MIDTRANS_SERVER_KEY belum dikonfigurasi. Menggunakan mode simulasi Sandbox lokal.");
    return {
      token: `sim-token-${orderId}-${Math.random().toString(36).substring(7)}`,
      redirectUrl: isProduction
        ? `https://app.midtrans.com/snap/v2/vtweb/${orderId}`
        : `https://app.sandbox.midtrans.com/snap/v2/vtweb/${orderId}`,
      orderId,
      grossAmount,
      isSimulation: true,
      message: "Midtrans belum dikonfigurasi. Menggunakan simulasi pembayaran Sandbox.",
    };
  }

  // Check if user accidentally configured a Client Key instead of a Server Key
  if (
    serverKey.includes("client") ||
    serverKey.startsWith("SB-Mid-client-") ||
    serverKey.startsWith("Mid-client-")
  ) {
    throw new Error(
      "MIDTRANS_SERVER_KEY tampaknya menggunakan Client Key (memuat 'client'). Harap gunakan Server Key Midtrans yang valid (awalan SB-Mid-server- untuk Sandbox atau Mid-server- untuk Production)."
    );
  }

  const authString = Buffer.from(`${serverKey}:`).toString("base64");

  const payload = {
    transaction_details: {
      order_id: orderId,
      gross_amount: grossAmount,
    },
    customer_details: {
      first_name: customer.namaPemilik,
      email: customer.email,
      phone: customer.noWa || "08123456789",
    },
    item_details: itemDetails || [
      {
        id: "kosly-pro-package",
        price: grossAmount,
        quantity: 1,
        name: "Paket Kosly Pro",
      },
    ],
    credit_card: {
      secure: true,
    },
    ...(expiresAt
      ? {
          expiry: {
            start_time: formatMidtransWibTimestamp(new Date()),
            unit: "hour",
            duration: Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 3_600_000)),
          },
        }
      : {}),
  };

  let response: Response;
  try {
    response = await fetch(snapApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Basic ${authString}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
  } catch (err: any) {
    if (
      err.name === "AbortError" ||
      err.name === "TimeoutError" ||
      err.code === "UND_ERR_CONNECT_TIMEOUT" ||
      err.code === "ETIMEDOUT" ||
      err.code === "ENOTFOUND" ||
      err.code === "ECONNREFUSED" ||
      err.message?.includes("timeout") ||
      err.message?.includes("fetch failed")
    ) {
      throw new Error(
        "Koneksi ke server pembayaran Midtrans timeout, silakan periksa koneksi internet dan coba lagi."
      );
    }
    throw new Error(
      `Gagal terhubung ke Midtrans: ${err.message || "Network error"}`
    );
  }

  let data: any = {};
  const responseText = await response.text();
  try {
    data = JSON.parse(responseText);
  } catch {
    data = { error: responseText || response.statusText };
  }

  if (!response.ok) {
    const errorMsg =
      (Array.isArray(data.error_messages) ? data.error_messages.join(", ") : null) ||
      data.message ||
      data.error ||
      data.status_message ||
      responseText ||
      response.statusText ||
      "Unauthorized";

    throw new Error(
      `Midtrans API error (${response.status}): ${errorMsg}. Endpoint: ${snapApiUrl}. Periksa kembali MIDTRANS_SERVER_KEY dan MIDTRANS_IS_PRODUCTION di file .env Anda.`
    );
  }

  return {
    token: data.token,
    redirectUrl: data.redirect_url,
    orderId,
    grossAmount,
    isSimulation: false,
  };
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  receivedSignature: string
): boolean {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!serverKey) {
    // If no server key configured, allow test notifications or bypass in sandbox/testing
    return true;
  }

  const rawString = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  const computedSignature = crypto
    .createHash("sha512")
    .update(rawString)
    .digest("hex");

  return computedSignature === receivedSignature;
}

export function getMidtransClientKey() {
  return (
    process.env.MIDTRANS_CLIENT_KEY ||
    process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ||
    ""
  )
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

export function isMidtransProduction() {
  const val =
    process.env.MIDTRANS_IS_PRODUCTION !== undefined
      ? process.env.MIDTRANS_IS_PRODUCTION
      : process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION;
  return (val || "").trim().replace(/^['"]|['"]$/g, "") === "true";
}

export class MidtransApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "MidtransApiError";
  }
}

export async function checkMidtransTransactionStatus(orderId: string) {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  const isProd = isMidtransProduction();
  const statusApiUrl = isProd
    ? `https://api.midtrans.com/v2/${orderId}/status`
    : `https://api.sandbox.midtrans.com/v2/${orderId}/status`;

  if (!serverKey || serverKey === "your-midtrans-server-key") {
    throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi untuk verifikasi status transaksi.");
  }

  const authString = Buffer.from(`${serverKey}:`).toString("base64");

  try {
    const response = await fetch(statusApiUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${authString}`,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new MidtransApiError(
        `Midtrans status API mengembalikan HTTP ${response.status}: ${body}`,
        response.status
      );
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Gagal memverifikasi status transaksi Midtrans:", error);
    throw error;
  }
}

export async function cancelMidtransTransaction(orderId: string) {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  const baseUrl = isMidtransProduction()
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";
  if (!serverKey || serverKey === "your-midtrans-server-key") {
    throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi untuk membatalkan transaksi.");
  }

  const response = await fetch(
    `${baseUrl}/v2/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`,
      },
      signal: AbortSignal.timeout(15000),
    }
  );
  const responseText = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(responseText);
  } catch {
    data = { message: responseText || response.statusText };
  }
  if (!response.ok) {
    const message = typeof data.status_message === "string"
      ? data.status_message
      : typeof data.message === "string"
        ? data.message
        : `HTTP ${response.status}`;
    throw new MidtransApiError(
      `Midtrans menolak pembatalan transaksi: ${message}`,
      response.status
    );
  }
  return data;
}

export function mapMidtransTransactionStatus(
  transactionStatus: unknown
): "success" | "pending" | "failed" {
  const status = String(transactionStatus || "").toLowerCase();
  if (status === "settlement" || status === "capture") return "success";
  if (status === "deny" || status === "expire" || status === "cancel" || status === "failure") {
    return "failed";
  }
  return "pending";
}
