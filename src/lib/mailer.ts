import nodemailer from "nodemailer";

function getEnv(key: string): string | undefined {
  return process.env[key];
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
  // Always log clearly to console in development
  console.log(
    `\n=== [KOSLY OTP] Type: ${type} | Email: ${email} | Kode OTP: ${otp} ===\n`
  );

  let subject = "Kode OTP Kosly Anda";
  if (type === "sign-in") {
    subject = "Kode OTP Masuk Kosly";
  } else if (type === "email-verification") {
    subject = "Verifikasi Email Kosly";
  } else if (type === "forget-password") {
    subject = "Reset Password Kosly";
  }

  const html = `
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

  const to = email;
  const resendApiKey = getEnv("RESEND_API_KEY") || process.env.RESEND_API_KEY;

  // 1. Resend HTTP API (Primary / Required on Cloudflare Workers)
  if (resendApiKey) {
    try {
      const fromEmail = getEnv("EMAIL_FROM") || process.env.EMAIL_FROM || getEnv("RESEND_FROM_EMAIL") || process.env.RESEND_FROM_EMAIL || "Kosly <noreply@kosly.web.id>";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to,
          subject,
          html,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        const errorMsg = errorData?.message || errorData?.error || (await res.text());
        throw new Error(`Resend API error (${res.status}): ${JSON.stringify(errorMsg)}`);
      }

      console.log(`[Resend] Successfully sent OTP email to ${email} via Resend`);
      return;
    } catch (error) {
      console.error("Error sending OTP email via Resend:", error);
      throw error;
    }
  }

  // 2. Fallback SMTP when RESEND_API_KEY is not set
  const smtpHost = getEnv("SMTP_HOST");
  const smtpPort = getEnv("SMTP_PORT") ? parseInt(getEnv("SMTP_PORT")!) : 465;
  const smtpUser = getEnv("SMTP_USER") || getEnv("SMTP_EMAIL") || getEnv("GMAIL_USER");
  const smtpPass = getEnv("SMTP_PASS") || getEnv("SMTP_PASSWORD") || getEnv("GMAIL_APP_PASSWORD");
  const smtpFrom = getEnv("SMTP_FROM") || getEnv("EMAIL_FROM") || smtpUser || "noreply@kosly.id";

  if (smtpHost && smtpUser && smtpPass) {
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

      const sendPromise = transporter.sendMail({
        from: smtpFrom,
        to: email,
        subject: subject,
        html: html,
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("SMTP sendMail timed out after 10 seconds")), 10000)
      );

      await Promise.race([sendPromise, timeoutPromise]);

      console.log(`[SMTP] Successfully sent OTP email to ${email} via SMTP (${smtpHost}:${smtpPort})`);
      return;
    } catch (error) {
      console.error("[SMTP] Failed to send OTP email via SMTP (or timed out):", error);
      throw error;
    }
  }

  if (!resendApiKey && !smtpHost) {
    console.log("[Mailer] No SMTP or Resend credentials configured. Email logged to console mock fallback only.");
  }
}
