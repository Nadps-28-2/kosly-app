import nodemailer from "nodemailer";

type OtpEmailProvider = "resend" | "smtp" | "none";

function sanitizeLogCode(value: string): string {
  return /^[a-zA-Z0-9_.-]{1,80}$/.test(value) ? value : "provider_error";
}

function getEnv(key: string): string | undefined {
  return process.env[key];
}

export function maskEmailAddress(email: string): string {
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return "***";
  return `${localPart[0]}***@${domain}`;
}

function logDelivery({
  result,
  email,
  flow,
  provider,
  providerStatus,
  providerId,
  errorCode,
}: {
  result: "sent" | "failed";
  email: string;
  flow: string;
  provider: OtpEmailProvider;
  providerStatus: number | null;
  providerId: string | null;
  errorCode?: string;
}) {
  const entry = {
    event: "otp_email_delivery",
    result,
    email: maskEmailAddress(email),
    flow,
    provider,
    providerStatus,
    providerId,
    ...(errorCode ? { errorCode } : {}),
  };
  const serialized = JSON.stringify(entry);
  if (result === "sent") {
    console.info("[OTP_EMAIL]", serialized);
  } else {
    console.error("[OTP_EMAIL]", serialized);
  }
}

function getErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return "delivery_error";
  }
  const code = error.code;
  return typeof code === "string" ? sanitizeLogCode(code) : "delivery_error";
}

export async function sendOtpEmail({
  email,
  otp,
  type,
}: {
  email: string;
  otp: string;
  type: string;
}) {
  const normalizedEmail = email.trim().toLowerCase();

  let subject = "Kode OTP Kosly Anda";
  if (type === "sign-in") {
    subject = "Kode OTP Masuk Kosly";
  } else if (type === "email-verification") {
    subject = "Verifikasi Email Kosly";
  } else if (type === "forget-password") {
    subject = "Reset Password Kosly";
  } else if (type === "change-email") {
    subject = "Verifikasi Email Baru Kosly";
  } else if (type === "email-change-notification") {
    subject = "Email Akun Kosly Berhasil Diubah";
  }

  const html = type === "email-change-notification"
    ? `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; background: #ffffff;">
      <div style="text-align: left; margin-bottom: 20px;">
        <img src="https://app.kosly.web.id/brand/kosly-logo.png" alt="Kosly" width="140" style="height: auto; display: block;" />
      </div>
      <h2 style="color: #0F6E56; margin-top: 0;">Email akun Kosly diubah</h2>
      <p>Halo,</p>
      <p>Email akun Kosly Anda baru saja diubah. Jika ini bukan Anda, segera hubungi dukungan Kosly.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
      <p style="font-size: 12px; color: #6b7280;">Kosly Management App &bull; <a href="https://app.kosly.web.id" style="color: #0F6E56; text-decoration: none;">Kosly</a></p>
    </div>
  `
    : `
    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; background: #ffffff;">
      <div style="text-align: left; margin-bottom: 20px;">
        <img src="https://app.kosly.web.id/brand/kosly-logo.png" alt="Kosly" width="140" style="height: auto; display: block;" />
      </div>
      <h2 style="color: #0F6E56; margin-top: 0;">Kosly Verification</h2>
      <p>Halo,</p>
      <p>Berikut adalah kode OTP Anda (${type}):</p>
      <div style="background: #f3f4f6; padding: 12px 20px; font-size: 24px; font-weight: bold; letter-spacing: 4px; display: inline-block; border-radius: 6px; margin: 16px 0; color: #04342C;">
        ${otp}
      </div>
      <p>Kode ini akan kedaluwarsa dalam beberapa menit. Jangan berikan kode ini kepada siapa pun.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
      <p style="font-size: 12px; color: #6b7280;">Kosly Management App &bull; <a href="https://app.kosly.web.id" style="color: #0F6E56; text-decoration: none;">https://app.kosly.web.id</a></p>
    </div>
  `;

  const resendApiKey = getEnv("RESEND_API_KEY");

  // 1. Resend HTTP API (primary provider)
  if (resendApiKey) {
    const fromEmail =
      getEnv("EMAIL_FROM") ||
      getEnv("RESEND_FROM_EMAIL") ||
      "Kosly <noreply@kosly.web.id>";
    let response: Response;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: normalizedEmail,
          subject,
          html,
        }),
      });
    } catch (error) {
      logDelivery({
        result: "failed",
        email: normalizedEmail,
        flow: type,
        provider: "resend",
        providerStatus: null,
        providerId: null,
        errorCode: getErrorCode(error),
      });
      throw new Error("OTP email delivery failed through Resend.");
    }

    let responseBody: Record<string, unknown> | null = null;
    try {
      const body = await response.json();
      if (typeof body === "object" && body !== null) {
        responseBody = body as Record<string, unknown>;
      }
    } catch {
      // The HTTP status still determines delivery success if the provider body is malformed.
    }
    const resendId =
      typeof responseBody?.id === "string" ? responseBody.id : null;

    if (!response.ok) {
      const providerError =
        typeof responseBody?.name === "string"
          ? sanitizeLogCode(responseBody.name)
          : typeof responseBody?.code === "string"
            ? sanitizeLogCode(responseBody.code)
            : `http_${response.status}`;
      logDelivery({
        result: "failed",
        email: normalizedEmail,
        flow: type,
        provider: "resend",
        providerStatus: response.status,
        providerId: resendId,
        errorCode: providerError,
      });
      throw new Error(`OTP email delivery failed through Resend (${response.status}).`);
    }

    logDelivery({
      result: "sent",
      email: normalizedEmail,
      flow: type,
      provider: "resend",
      providerStatus: response.status,
      providerId: resendId,
    });
    return;
  }

  // 2. Fallback SMTP when RESEND_API_KEY is not set
  const smtpHost = getEnv("SMTP_HOST");
  const smtpPort = getEnv("SMTP_PORT") ? parseInt(getEnv("SMTP_PORT")!) : 465;
  const smtpUser = getEnv("SMTP_USER") || getEnv("SMTP_EMAIL") || getEnv("GMAIL_USER");
  const smtpPass = getEnv("SMTP_PASS") || getEnv("SMTP_PASSWORD") || getEnv("GMAIL_APP_PASSWORD");
  const smtpFrom = getEnv("SMTP_FROM") || getEnv("EMAIL_FROM") || smtpUser || "noreply@kosly.id";
  const hasAnySmtpConfig = Boolean(smtpHost || smtpUser || smtpPass);

  if (smtpHost && smtpUser && smtpPass) {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error("SMTP sendMail timed out")),
          10000
        );
      });
      const info = await Promise.race([
        transporter.sendMail({
          from: smtpFrom,
          to: normalizedEmail,
          subject,
          html,
        }),
        timeoutPromise,
      ]);
      const smtpStatusMatch =
        typeof info.response === "string" ? info.response.match(/^(\d{3})/) : null;
      logDelivery({
        result: "sent",
        email: normalizedEmail,
        flow: type,
        provider: "smtp",
        providerStatus: smtpStatusMatch ? Number(smtpStatusMatch[1]) : null,
        providerId: info.messageId || null,
      });
      return;
    } catch (error) {
      const responseCode =
        typeof error === "object" &&
        error !== null &&
        "responseCode" in error &&
        typeof error.responseCode === "number"
          ? error.responseCode
          : null;
      const providerId =
        typeof error === "object" &&
        error !== null &&
        "messageId" in error &&
        typeof error.messageId === "string"
          ? error.messageId
          : null;
      logDelivery({
        result: "failed",
        email: normalizedEmail,
        flow: type,
        provider: "smtp",
        providerStatus: responseCode,
        providerId,
        errorCode: getErrorCode(error),
      });
      throw new Error("OTP email delivery failed through SMTP.");
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  logDelivery({
    result: "failed",
    email: normalizedEmail,
    flow: type,
    provider: hasAnySmtpConfig ? "smtp" : "none",
    providerStatus: null,
    providerId: null,
    errorCode: hasAnySmtpConfig ? "smtp_configuration_incomplete" : "provider_not_configured",
  });
  throw new Error("OTP email delivery provider is not configured.");
}
