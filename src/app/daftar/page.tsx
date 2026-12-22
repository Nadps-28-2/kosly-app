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
  const msg = (error?.message || "").toLowerCase();

  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    code === "INVALID_PASSWORD" ||
    code === "USER_NOT_FOUND" ||
    msg.includes("invalid email or password") ||
    msg.includes("invalid password") ||
    msg.includes("user not found")
  ) {
    return "Email atau kata sandi salah. Silakan periksa kembali.";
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
    return "Terlalu banyak percobaan. Mohon tunggu beberapa saat sebelum mencoba kembali.";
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

export default function DaftarPage() {
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    updateOwnerProfile,
    updatePropertyInfo,
    showToast,
    dismissToast,
  } = useKosly();

  const [step, setStep] = useState<"form" | "otp">("form");
  const [namaPemilik, setNamaPemilik] = useState("");
  const [namaKos, setNamaKos] = useState("");
  const [noWa, setNoWa] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qEmail = params.get("email");
      const qStep = params.get("step");
      if (qEmail) {
        setEmail(qEmail);
      }
      if (qStep === "otp") {
        setStep("otp");
      }
      const draftStr = localStorage.getItem("kosly_signup_draft");
      if (draftStr) {
        try {
          const draft = JSON.parse(draftStr);
          if (draft.namaPemilik) setNamaPemilik(draft.namaPemilik);
          if (draft.namaKos) setNamaKos(draft.namaKos);
          if (draft.noWa) setNoWa(draft.noWa);
          if (draft.email && !qEmail) setEmail(draft.email);
        } catch {}
      }
    }
  }, []);

  const handleRegisterForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!namaPemilik || !namaKos || !noWa || !normalizedEmail || !password) {
      showToast({ title: "Form belum lengkap", detail: "Harap isi semua kolom pendaftaran.", tone: "warning" });
      return;
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(
        "kosly_signup_draft",
        JSON.stringify({ namaPemilik, namaKos, noWa, email: normalizedEmail })
      );
    }

    setLoading(true);
    try {
      const { data, error } = await authClient.signUp.email({
        email: normalizedEmail,
        password,
        name: namaPemilik,
      });
      if (error) {
        showToast({
          title: "Gagal mendaftar",
          detail: getIndonesianAuthError(error, "Terjadi kesalahan saat pendaftaran akun."),
          tone: "warning",
        });
        return;
      }

      setStep("otp");
      router.replace(`/daftar?step=otp&email=${encodeURIComponent(normalizedEmail)}`);
      const otpRes = await requestOtpEmail(normalizedEmail, "email-verification");
      if (otpRes.error) {
        showToast({
          title: "Gagal mengirim OTP",
          detail: getIndonesianAuthError(otpRes.error, "Gagal mengirim kode verifikasi email."),
          tone: "warning",
        });
      } else {
        showToast({
          title: "Kode OTP Terkirim",
          detail: `Periksa kotak masuk email ${normalizedEmail} untuk verifikasi pendaftaran.`,
          tone: "info",
        });
      }
    } catch (err: any) {
      showToast({
        title: "Gagal mendaftar",
        detail: getIndonesianAuthError(err, "Terjadi kesalahan koneksi."),
        tone: "warning",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    try {
    const { error } = await requestOtpEmail(email, "email-verification");
      if (error) {
        showToast({
          title: "Gagal mengirim OTP",
          detail: getIndonesianAuthError(error, "Gagal mengirim kode verifikasi email."),
          tone: "warning",
        });
        return;
      }
      showToast({
        title: "Kode OTP baru dikirim",
        detail: `Periksa email ${email.trim().toLowerCase()}.`,
        tone: "info",
      });
    } catch (err: any) {
      showToast({
        title: "Gagal mengirim OTP",
        detail: getIndonesianAuthError(err, "Terjadi kesalahan koneksi saat mengirim ulang OTP."),
        tone: "warning",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.length < 4) {
      showToast({ title: "Kode OTP tidak valid", detail: "Masukkan minimal 4 digit kode OTP yang diterima.", tone: "warning" });
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await authClient.emailOtp.verifyEmail({
        email: email.trim().toLowerCase(),
        otp: otpCode,
      });
      if (error) {
        showToast({
          title: "Verifikasi Gagal",
          detail: getIndonesianAuthError(error, "Kode OTP salah atau kedaluwarsa."),
          tone: "warning",
        });
      } else {
        if (namaPemilik.trim() && noWa.trim()) {
          updateOwnerProfile(namaPemilik, noWa);
        }
        if (namaKos.trim()) {
          updatePropertyInfo(namaKos, "Alamat belum diisi");
        }
        try {
          await fetch("/api/account/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              namaPemilik: namaPemilik.trim(),
              noWa: noWa.trim(),
              namaKos: namaKos.trim(),
            }),
          });
          await authClient.signOut();
        } catch {
          // Ignore
        }
        router.push("/masuk?registered=1");
      }
    } catch (err: any) {
      showToast({
        title: "Verifikasi Gagal",
        detail: getIndonesianAuthError(err, "Terjadi kesalahan koneksi."),
        tone: "warning",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    dismissToast();
    if (namaPemilik.trim() && noWa.trim()) {
      updateOwnerProfile(namaPemilik, noWa);
    }
    if (namaKos.trim()) {
      updatePropertyInfo(namaKos, "Alamat belum diisi");
    }
    try {
      if (namaPemilik.trim() || noWa.trim() || namaKos.trim()) {
        await fetch("/api/account/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            namaPemilik: namaPemilik.trim() || "Pemilik Kos",
            noWa: noWa.trim(),
            namaKos: namaKos.trim(),
          }),
        }).catch(() => {});
      }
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
      className="min-h-screen bg-[var(--bg-subtle)] lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(480px,0.92fr)]"
      style={{ backgroundColor: "var(--bg-subtle)" }}
    >
      <section className="relative hidden min-h-screen overflow-hidden bg-[#073b30] text-white lg:sticky lg:top-0 lg:h-screen lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="absolute inset-0 overflow-hidden">
          <Image
            src="/dashboard.png"
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 55vw, 0px"
            className="scale-[1.3] object-cover object-[76%_center]"
          />
        </div>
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

        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-50 backdrop-blur-sm">
            MULAI KELOLA KOS DENGAN LEBIH RAPI
          </span>
          <h1 className="mt-6 max-w-lg text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
            Semua urusan kos, lebih ringan dari hari pertama.
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-emerald-50/85">
            Pantau tren pemasukan dan rincian bulanan dalam satu dashboard.
          </p>

          <div className="mt-8 space-y-3">
            {[
              "1 kos hingga 40 kamar dalam satu akun",
              "Trial 14 hari tanpa kartu atau pembayaran di awal",
              "Kwitansi otomatis setelah pembayaran dicatat",
            ].map((benefit) => (
              <div
                key={benefit}
                className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-semibold text-emerald-50 backdrop-blur-md"
              >
                <CheckCircleIcon className="h-5 w-5 shrink-0 text-[#70e0b0]" />
                <span>{benefit}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-emerald-50/65">
          Kos tertata, hati tenang.
        </p>
      </section>

      <div className="flex min-h-screen flex-col px-4 py-6 sm:px-6 lg:px-8 xl:px-12">
        <header className="mx-auto flex w-full max-w-lg items-center justify-between">
          <Link href="/" className="no-underline lg:hidden" aria-label="Beranda Kosly">
            <KoslyLogo />
          </Link>
          <span className="hidden text-sm font-semibold text-[var(--text-muted)] lg:block">
            Buat akun Kosly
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

      <main className="mx-auto my-8 w-full max-w-lg lg:my-auto">
        <div className="kosly-surface p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">
              {step === "form" ? "Daftar Akun Kosly" : "Verifikasi OTP Email"}
            </h1>
            <p className="text-[14px] mt-1" style={{ color: "var(--text-muted)" }}>
              {step === "form"
                ? "Coba seluruh fitur 14 hari tanpa kartu atau pembayaran di awal."
                : `Masukkan kode OTP verifikasi yang telah dikirim ke ${email}.`}
            </p>
          </div>

          {step === "form" && (
            <>
              <div className="kosly-card p-3.5 space-y-1.5 text-[13px]">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircleIcon className="w-4 h-4 shrink-0" />
                  <span>1 akun untuk 1 kos hingga 40 kamar</span>
                </div>
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircleIcon className="w-4 h-4 shrink-0" />
                  <span>Login aman via Google OAuth & Email OTP</span>
                </div>
              </div>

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
                    <span>Lanjutkan dengan Google</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px bg-[var(--border-color)]" />
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>atau dengan Email & OTP</span>
                <div className="flex-1 h-px bg-[var(--border-color)]" />
              </div>

              <form onSubmit={handleRegisterForm} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-nama" className="block text-[14px] font-semibold mb-1.5">
                      Nama pemilik
                    </label>
                    <input
                      id="reg-nama"
                      type="text"
                      placeholder="Masukkan nama lengkap pemilik"
                      value={namaPemilik}
                      onChange={(e) => {
                        setNamaPemilik(e.target.value);
                        dismissToast();
                      }}
                      required
                      className="kosly-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-wa" className="block text-[14px] font-semibold mb-1.5">
                      Nomor WhatsApp
                    </label>
                    <input
                      id="reg-wa"
                      type="tel"
                      placeholder="Masukkan nomor WhatsApp aktif"
                      value={noWa}
                      onChange={(e) => {
                        setNoWa(e.target.value);
                        dismissToast();
                      }}
                      required
                      className="kosly-input tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-kos" className="block text-[14px] font-semibold mb-1.5">
                    Nama kos
                  </label>
                  <input
                    id="reg-kos"
                    type="text"
                    placeholder="Masukkan nama kos"
                    value={namaKos}
                    onChange={(e) => {
                      setNamaKos(e.target.value);
                      dismissToast();
                    }}
                    required
                    className="kosly-input"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-[14px] font-semibold mb-1.5">
                    Email (Verifikasi OTP)
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="Masukkan alamat email aktif"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      dismissToast();
                    }}
                    required
                    className="kosly-input"
                  />
                </div>

                <div>
                  <label htmlFor="reg-pass" className="block text-[14px] font-semibold mb-1.5">
                    Kata sandi
                  </label>
                  <div className="relative">
                    <input
                      id="reg-pass"
                      type={showPassword ? "text" : "password"}
                      placeholder="Buat kata sandi minimal 8 karakter"
                      minLength={8}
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

                <button type="submit" disabled={loading} className="kosly-btn-primary w-full">
                  {loading ? "Mengirim Kode OTP..." : "Kirim OTP & Lanjutkan"}
                </button>
              </form>
            </>
          )}

          {step === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label htmlFor="otp-input" className="block text-[14px] font-semibold mb-1.5">
                  Masukkan Kode OTP (6 Digit)
                </label>
                <input
                  id="otp-input"
                  type="text"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value);
                    dismissToast();
                  }}
                  required
                  className="kosly-input text-center text-2xl tracking-widest tabular-nums font-extrabold"
                />
                <p className="text-[12px] mt-2" style={{ color: "var(--text-muted)" }}>
                  Tidak menerima kode?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      dismissToast();
                      void handleResendOtp();
                    }}
                    disabled={loading}
                    className="font-semibold underline cursor-pointer bg-transparent border-0"
                    style={{ color: "var(--brand-secondary)" }}
                  >
                    {loading ? "Mengirim..." : "Kirim ulang OTP"}
                  </button>
                </p>
              </div>

              <button type="submit" disabled={loading} className="kosly-btn-primary w-full">
                {loading ? "Memverifikasi..." : "Verifikasi & Masuk ke Dashboard"}
              </button>
            </form>
          )}

          <p
            className="pt-4 border-t text-center text-[14px]"
            style={{ borderColor: "var(--border-color)", color: "var(--text-muted)" }}
          >
            Sudah memiliki akun?{" "}
            <Link
              href="/masuk"
              className="font-semibold no-underline"
              style={{ color: "var(--brand-secondary)" }}
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </main>

      <footer className="max-w-lg w-full mx-auto text-center text-[13px]" style={{ color: "var(--text-muted)" }}>
        Aman dan nyaman untuk mengelola kos.
      </footer>
      </div>
    </div>
  );
}
