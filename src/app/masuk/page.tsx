"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useKosly } from "@/context/KoslyContext";
import { KoslyLogo } from "@/components/KoslyLogo";
import { CheckCircleIcon, EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from "@/components/Icons";
import { authClient, requestOtpEmail } from "@/lib/auth-client";

function getIndonesianAuthError(error: any, fallback: string): string {
  const code = error?.code || "";
  const status = error?.status;
  const msg = (error?.message || "").toLowerCase();

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    msg.includes("timeout") ||
    msg.includes("network") ||
    msg.includes("failed to fetch")
  ) {
    return "Terjadi gangguan koneksi atau masalah server. Silakan coba beberapa saat lagi.";
  }

  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    code === "INVALID_PASSWORD" ||
    code === "USER_NOT_FOUND" ||
    status === 401 ||
    msg.includes("invalid email or password") ||
    msg.includes("invalid password") ||
    msg.includes("user not found") ||
    msg.includes("incorrect password")
  ) {
    return "Email atau kata sandi salah. Silakan periksa kembali email dan kata sandi Anda.";
  }

  if (
    code === "EMAIL_ALREADY_EXISTS" ||
    code === "USER_ALREADY_EXISTS" ||
    msg.includes("already exists") ||
    msg.includes("email already") ||
    msg.includes("user already")
  ) {
    return "Email ini sudah terdaftar. Silakan gunakan email lain atau masuk ke akun Anda.";
  }

  if (
    code === "TOO_MANY_REQUESTS" ||
    code === "RATE_LIMITED" ||
    msg.includes("too many requests") ||
    msg.includes("rate limit")
  ) {
    return "Terlalu banyak percobaan masuk. Mohon tunggu beberapa saat sebelum mencoba kembali.";
  }

  if (
    code === "INVALID_EMAIL" ||
    msg.includes("invalid email") ||
    msg.includes("format email")
  ) {
    return "Format alamat email tidak valid. Periksa kembali penulisan email Anda.";
  }

  if (
    code === "INVALID_OTP" ||
    msg.includes("invalid otp") ||
    msg.includes("verification code") ||
    msg.includes("expired")
  ) {
    return "Kode OTP salah atau sudah kedaluwarsa. Silakan periksa kembali atau kirim ulang kode baru.";
  }

  return error?.message || fallback;
}

export default function MasukPage() {
  const router = useRouter();
  const { theme, toggleTheme, showToast, dismissToast } = useKosly();

  const [mode, setMode] = useState<"login" | "reset" | "otp_verify">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const resetMode = params.get("mode");
      const resetEmail = params.get("email");
      if (resetMode === "reset") {
        setMode("reset");
        if (resetEmail) setEmail(resetEmail);
      } else if (resetMode === "otp_verify" && resetEmail) {
        setMode("otp_verify");
        setEmail(resetEmail);
      }
      if (params.get("registered") === "1") {
        showToast({
          title: "Pendaftaran Berhasil",
          detail: "Akun Anda telah berhasil dibuat. Silakan masuk dengan email dan kata sandi baru Anda.",
          tone: "success",
        });
      }
      if (params.get("expired") === "1") {
        const msg = "Sesi Anda telah berakhir, silakan masuk kembali.";
        setErrorMessage(msg);
        showToast({
          title: "Sesi Telah Berakhir",
          detail: msg,
          tone: "warning",
        });
      }
    }
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");
    dismissToast();

    try {
      if (mode === "login") {
        const cleanedEmail = email.trim().toLowerCase();
        const { data, error } = await authClient.signIn.email({
          email: cleanedEmail,
          password,
        });
        if (error) {
          const detail = getIndonesianAuthError(error, "Periksa kembali email dan kata sandi Anda.");
          setErrorMessage(detail);
          showToast({
            title: "Gagal masuk",
            detail,
            tone: "warning",
          });
          setLoading(false);
          return;
        }

        const user = (data as any)?.user;
        if (user && user.emailVerified === false) {
          await authClient.signOut();
          const { error: otpError } = await requestOtpEmail(cleanedEmail, "email-verification");
          if (otpError) {
            showToast({
              title: "Gagal mengirim OTP",
              detail: getIndonesianAuthError(otpError, "Gagal mengirim kode verifikasi. Anda dapat mencoba ulang dari halaman OTP."),
              tone: "warning",
            });
          } else {
            showToast({
              title: "Email Belum Diverifikasi",
              detail: "Kode OTP dikirim. Silakan periksa email Anda untuk melanjutkan.",
              tone: "warning",
            });
          }
          setLoading(false);
          router.push(`/daftar?step=otp&email=${encodeURIComponent(cleanedEmail)}`);
          return;
        }

        let targetPath = "/dashboard";
        try {
          const roleRes = await fetch("/api/auth/session-role");
          const roleJson = await roleRes.json();
          if (roleJson.success && roleJson.user?.isAdmin) {
            showToast({
              title: "Berhasil masuk sebagai Super Admin",
              detail: "Mengarahkan ke panel Super Admin...",
              tone: "success",
            });
            targetPath = "/admin";
          } else {
            showToast({
              title: "Berhasil masuk ke Kosly",
              detail: "Selamat datang kembali di ringkasan kos Anda.",
              tone: "success",
            });
          }
        } catch (e) {
          showToast({
            title: "Berhasil masuk ke Kosly",
            detail: "Selamat datang kembali di ringkasan kos Anda.",
            tone: "success",
          });
        }
        window.location.assign(targetPath);
        return;
      } else if (mode === "reset") {
        const { data, error } = await requestOtpEmail(email, "forget-password");
        if (error) {
          const detail = getIndonesianAuthError(error, "Terjadi kesalahan saat mengirim kode OTP pemulihan.");
          setErrorMessage(detail);
          showToast({
            title: "Gagal mengirim OTP",
            detail,
            tone: "warning",
          });
          setLoading(false);
          return;
        } else {
          showToast({
            title: "Kode OTP Pemulihan Terkirim",
            detail: `Periksa kotak masuk email ${email} untuk kode OTP 6 digit pemulihan sandi.`,
            tone: "info",
          });
          setMode("otp_verify");
          router.replace(
            `/masuk?mode=otp_verify&email=${encodeURIComponent(email.trim())}`
          );
          setLoading(false);
        }
      } else if (mode === "otp_verify") {
        if (!otpCode || !newPassword) {
          const detail = "Masukkan kode OTP dan kata sandi baru.";
          setErrorMessage(detail);
          showToast({ title: "Form belum lengkap", detail, tone: "warning" });
          setLoading(false);
          return;
        }
        const { data, error } = await authClient.emailOtp.resetPassword({
          email: email.trim().toLowerCase(),
          otp: otpCode,
          password: newPassword,
        });
        if (error) {
          const detail = getIndonesianAuthError(error, "Kode OTP salah atau kedaluwarsa. Silakan coba lagi.");
          setErrorMessage(detail);
          showToast({
            title: "Gagal mereset kata sandi",
            detail,
            tone: "warning",
          });
          setLoading(false);
          return;
        } else {
          try {
            await authClient.signOut();
          } catch {}
          setErrorMessage("");
          showToast({
            title: "Kata sandi berhasil diubah",
            detail: "Silakan masuk dengan kata sandi baru Anda.",
            tone: "success",
          });
          setMode("login");
          router.replace("/masuk");
          setEmail("");
          setPassword("");
          setOtpCode("");
          setNewPassword("");
          setLoading(false);
        }
      }
    } catch (err: any) {
      const detail = getIndonesianAuthError(err, "Terjadi kesalahan koneksi saat masuk.");
      setErrorMessage(detail);
      showToast({
        title: "Gagal masuk",
        detail,
        tone: "warning",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    dismissToast();
    try {
      const { data, error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (error) {
        showToast({
          title: "Gagal masuk dengan Google",
          detail: getIndonesianAuthError(error, "Masuk dengan Google dibatalkan atau gagal. Silakan coba lagi."),
          tone: "warning",
        });
      }
    } catch (err: any) {
      showToast({
        title: "Gagal masuk dengan Google",
        detail: getIndonesianAuthError(err, "Masuk dengan Google dibatalkan atau gagal. Silakan coba lagi."),
        tone: "warning",
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[var(--bg-subtle)] lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(440px,0.92fr)]"
      style={{ backgroundColor: "var(--bg-subtle)" }}
    >
      <section className="relative hidden min-h-screen overflow-hidden bg-[#073b30] text-white lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <Image
          src="/dashboard.png"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 55vw, 0px"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#032b24]/95 via-[#064c3d]/75 to-[#0f6e56]/65" />
        <Link
          href="/"
          className="relative z-10 inline-flex w-fit rounded-lg bg-white/10 p-2 backdrop-blur-sm"
          aria-label="Beranda Kosly"
        >
          <Image
            src="/brand/kosly-logo-untuk-latar-gelap.svg"
            alt="Kosly"
            width={184}
            height={56}
            className="h-11 w-auto"
          />
        </Link>

        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-50 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-[#70e0b0]" />
            RINGKASAN KOS DALAM SATU LAYAR
          </span>
          <h1 className="mt-6 max-w-xl text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
            Pantau kondisi kos, tanpa kehilangan detail.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-emerald-50/85">
            Lihat pemasukan, status tagihan, dan keterisian kamar dengan lebih jelas.
          </p>

          <div className="mt-9 grid max-w-xl grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-xs font-medium text-emerald-50/75">Kapasitas satu kos</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">40 kamar</p>
              <p className="mt-1 text-xs text-emerald-50/75">Dalam satu akun</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-xs font-medium text-emerald-50/75">Status tagihan</p>
              <p className="mt-1 text-2xl font-extrabold">Terlacak</p>
              <p className="mt-1 text-xs text-emerald-50/75">Ringkasan dalam satu layar</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-emerald-50/65">
          Kos tertata, hati tenang.
        </p>
      </section>

      <div className="flex min-h-screen flex-col px-4 py-6 sm:px-6 lg:px-10 xl:px-14">
        <header className="mx-auto flex w-full max-w-md items-center justify-between lg:max-w-lg">
          <Link href="/" className="no-underline lg:hidden" aria-label="Beranda Kosly">
            <KoslyLogo />
          </Link>
          <span className="hidden text-sm font-semibold text-[var(--text-muted)] lg:block">
            Selamat datang kembali
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="kosly-btn-outline-sm ml-auto"
            aria-label="Ganti tampilan warna"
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
        </header>

      <main className="mx-auto my-8 w-full max-w-md lg:my-auto lg:max-w-lg">
        <div className="kosly-surface p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
              {mode === "login"
                ? "Masuk ke Kosly"
                : mode === "reset"
                  ? "Lupa Kata Sandi"
                  : "Verifikasi OTP & Kata Sandi Baru"}
            </h1>
            <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
              {mode === "login"
                ? "Kelola kos tanpa buku catatan."
                : mode === "reset"
                  ? "Masukkan email akun Anda untuk menerima kode OTP pemulihan sandi."
                  : `Masukkan kode OTP 6 digit yang dikirim ke ${email} beserta kata sandi baru.`}
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg text-[13px] font-medium bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
              {errorMessage}
            </div>
          )}

          {mode === "login" && (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleLoading}
                className="kosly-btn-outline w-full justify-center gap-3 py-3 cursor-pointer disabled:opacity-50"
              >
                {googleLoading ? (
                  <span>Menghubungkan ke Google...</span>
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.19v3.15C3.17 21.32 7.22 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.19C.43 8.1 0 9.99 0 12s.43 3.9 1.19 5.42l4.09-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.22 0 3.17 2.68 1.19 6.58l4.09 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                    <span>Masuk dengan Google</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px bg-[var(--border-color)]" />
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>atau dengan Email</span>
                <div className="flex-1 h-px bg-[var(--border-color)]" />
              </div>
            </>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[14px] font-semibold mb-1.5">
                Email pemilik
              </label>
              <input
                id="login-email"
                type="email"
                placeholder="Masukkan email Anda"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  dismissToast();
                }}
                required
                className="kosly-input"
              />
            </div>

            {mode === "login" && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-pass" className="block text-[14px] font-semibold">
                    Kata sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("reset");
                      const resetEmail = email.trim();
                      router.replace(
                        `/masuk?mode=reset${resetEmail ? `&email=${encodeURIComponent(resetEmail)}` : ""}`
                      );
                      dismissToast();
                    }}
                    className="text-[13px] font-semibold cursor-pointer bg-transparent border-0"
                    style={{ color: "var(--brand-secondary)" }}
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-pass"
                    type={showPassword ? "text" : "password"}
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      dismissToast();
                    }}
                    required
                    className="kosly-input pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer bg-transparent border-0"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Tampilkan atau sembunyikan kata sandi"
                  >
                    {showPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === "otp_verify" && (
              <>
                <div>
                  <label htmlFor="reset-otp" className="block text-[14px] font-semibold mb-1.5">
                    Kode OTP Pemulihan (6 Digit)
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    maxLength={6}
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value);
                      dismissToast();
                    }}
                    required
                    className="kosly-input text-center text-xl tracking-widest tabular-nums font-extrabold"
                  />
                </div>

                <div>
                  <label htmlFor="new-pass" className="block text-[14px] font-semibold mb-1.5">
                    Kata sandi baru
                  </label>
                  <div className="relative">
                    <input
                      id="new-pass"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="Minimal 8 karakter"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        dismissToast();
                      }}
                      required
                      className="kosly-input pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer bg-transparent border-0"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Tampilkan atau sembunyikan kata sandi baru"
                    >
                      {showNewPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            <button type="submit" disabled={loading} className="kosly-btn-primary w-full">
              {loading
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk"
                  : mode === "reset"
                    ? "Kirim Kode OTP Pemulihan"
                    : "Simpan Kata Sandi Baru"}
            </button>
          </form>

          <div
            className="pt-4 border-t text-center text-[14px] space-y-2"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
          >
            {mode !== "login" ? (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  router.replace("/masuk");
                  setEmail("");
                  setPassword("");
                  setOtpCode("");
                  setNewPassword("");
                  setErrorMessage("");
                  dismissToast();
                }}
                className="font-semibold cursor-pointer bg-transparent border-0"
                style={{ color: "var(--brand-secondary)" }}
              >
                Kembali ke halaman masuk
              </button>
            ) : (
              <p>
                Belum memiliki akun?{" "}
                <Link
                  href="/daftar"
                  className="font-semibold no-underline"
                  style={{ color: "var(--brand-secondary)" }}
                >
                  Daftar Gratis
                </Link>
              </p>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-[13px]" style={{ color: "var(--text-muted)" }}>
        Aman dan nyaman untuk mengelola kos.
      </footer>
      </div>
    </div>
  );
}
