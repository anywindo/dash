"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { showToast } from "@/components/ui/toast";
import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "@/lib/legal";

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileTheme, setTurnstileTheme] = useState<"light" | "dark">(
    "light"
  );
  const [businessName, setBusinessName] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  // const [googleLoading, setGoogleLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const turnstileRef = useRef<TurnstileInstance | null>(null);

  useEffect(() => {
    try {
      const savedEmail = window.localStorage.getItem(
        "ibooth_dash_remember_email"
      );
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const syncTheme = () => {
      const attr = document.documentElement.dataset.theme;
      if (attr === "dark" || attr === "light") {
        setTurnstileTheme(attr);
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setTurnstileTheme("dark");
      } else {
        setTurnstileTheme("light");
      }
    };

    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  function resetCaptcha() {
    setCaptchaToken(null);
    setTurnstileFailed(false);
    turnstileRef.current?.reset();
  }

  function switchMode(nextMode: "login" | "register" | "forgot") {
    setMode(nextMode);
    setShowPassword(false);
    setStatusMessage(null);
    setAgeConfirmed(false);
    setLegalAccepted(false);
    resetCaptcha();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);

    if (mode === "register" && (!ageConfirmed || !legalAccepted)) {
      const msg =
        "Centang konfirmasi usia dan persetujuan dokumen hukum sebelum mendaftar.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
      return;
    }

    if (turnstileSiteKey && !captchaToken) {
      const msg =
        "Silakan selesaikan verifikasi keamanan (Turnstile) terlebih dahulu.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
      return;
    }

    setLoading(true);
    const activeToken = captchaToken || undefined;

    try {
      const supabase = createBrowserSupabaseClient();

      if (mode === "forgot") {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
            ...(activeToken ? { captchaToken: activeToken } : {}),
          }
        );
        if (resetErr) throw resetErr;

        resetCaptcha();
        const resetMsg =
          "Link reset password telah dikirim ke email Anda. Silakan cek kotak masuk atau folder spam.";
        setStatusMessage({ type: "success", text: resetMsg });
        showToast(resetMsg, "success");
        return;
      }

      if (mode === "register") {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              business_name: businessName.trim() || undefined,
              legal_version: LEGAL_VERSION,
              legal_accepted_at: new Date().toISOString(),
              legal_documents: LEGAL_DOCUMENTS.map((doc) => doc.slug),
              legal_age_confirmed: true,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            ...(activeToken ? { captchaToken: activeToken } : {}),
          },
        });

        if (signUpErr) throw signUpErr;

        if (!data.session) {
          resetCaptcha();
          const confirmMsg =
            "Akun berhasil dibuat. Silakan cek email Anda untuk konfirmasi sebelum masuk.";
          setStatusMessage({ type: "success", text: confirmMsg });
          showToast(confirmMsg, "success");
          setMode("login");
          setShowPassword(false);
          return;
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
          options: activeToken ? { captchaToken: activeToken } : undefined,
        });
        if (signInErr) throw signInErr;
      }

      const onboardingRes = await fetch("/api/tenant/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim() || undefined,
          ...(mode === "register"
            ? { acceptedLegalVersion: LEGAL_VERSION, ageConfirmed: true }
            : {}),
        }),
      });

      if (!onboardingRes.ok) {
        const payload = (await onboardingRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(payload.error || "Gagal menyiapkan akun tenant");
      }

      try {
        if (rememberMe && email.trim()) {
          window.localStorage.setItem(
            "ibooth_dash_remember_email",
            email.trim()
          );
        } else {
          window.localStorage.removeItem("ibooth_dash_remember_email");
        }
      } catch {
        // Ignore storage errors
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      resetCaptcha();
      const msg = err instanceof Error ? err.message : "Autentikasi gagal";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  // async function handleGoogleLogin() {
  //   setStatusMessage(null);
  //   setGoogleLoading(true);
  //   try {
  //     const supabase = createBrowserSupabaseClient();
  //     const { error: oauthErr } = await supabase.auth.signInWithOAuth({
  //       provider: "google",
  //       options: {
  //         redirectTo: `${window.location.origin}/auth/callback`,
  //       },
  //     });
  //     if (oauthErr) throw oauthErr;
  //   } catch (err) {
  //     const msg =
  //       err instanceof Error ? err.message : "Gagal masuk dengan Google";
  //     setStatusMessage({ type: "error", text: msg });
  //     showToast(msg, "error");
  //     setGoogleLoading(false);
  //   }
  // }

  const pageHeading =
    mode === "login"
      ? "Masuk ke iBooth Dash"
      : mode === "register"
        ? "Daftar akun tenant"
        : "Reset password";

  const pageSubtitle =
    mode === "login"
      ? "Pantau mesin photobooth, harga sesi, dan transaksi."
      : mode === "register"
        ? "Buat akun pemilik untuk langsung menyiapkan tenant pertama."
        : "Masukkan email terdaftar untuk menerima link atur ulang password.";

  return (
    <main className="min-h-dvh bg-background">
      <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Desktop Editorial Brand Canvas */}
        <aside className="hidden lg:flex lg:p-4">
          <div className="relative flex w-full flex-col overflow-hidden rounded-[24px] bg-[#090d1f] p-10 text-white shadow-xl ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mainsite_bg.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#080d1c]/70 via-[#0a1226]/25 to-transparent"
            />

            <div className="relative z-10 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="iBooth" className="h-8 w-auto" />
            </div>

            <div className="relative z-10 my-auto py-8">
              <h2 className="max-w-[15ch] text-[38px] font-extrabold leading-[1.06] tracking-[-0.03em] text-white xl:text-[42px]">
                Satu{" "}
                <span className="font-light italic">dashboard</span> untuk semua
                mesin <span className="font-light">iBooth</span>.
              </h2>
            </div>
          </div>
        </aside>

        {/* Auth Workspace (Mobile Header + Sheet / Desktop Centered Form) */}
        <section className="relative flex flex-col bg-background">
          {/* Desktop Theme Toggle */}
          <div className="absolute right-6 top-6 hidden lg:block">
            <ThemeToggle />
          </div>

          {/* Mobile Atmospheric Brand Header */}
          <div className="relative overflow-hidden bg-[#090d1f] px-5 pb-12 pt-[calc(16px+env(safe-area-inset-top))] text-white lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/mainsite_bg.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#080d1c]/20 via-[#0a1226]/40 to-[#080d1c]/75"
            />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/favicon-96x96.png"
                  alt=""
                  aria-hidden="true"
                  className="h-8 w-8 rounded-[9px] object-contain"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/ibootlogo-w.png"
                  alt="iBooth"
                  className="h-[22px] w-auto"
                />
              </div>
              <ThemeToggle className="h-9 w-9 rounded-full bg-white/10 text-white backdrop-blur-sm hover:bg-white/20" />
            </div>

            <div className="relative z-10 mt-4">
              <h1 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-white">
                {pageHeading}
              </h1>
              <p className="mt-1 text-[13px] leading-snug text-white/75">
                {pageSubtitle}
              </p>
            </div>
          </div>

          {/* Form Surface */}
          <div className="relative z-10 -mt-6 flex-1 rounded-t-[24px] bg-card px-5 pb-[calc(28px+env(safe-area-inset-bottom))] pt-6 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] lg:mt-0 lg:flex lg:flex-col lg:justify-center lg:rounded-none lg:bg-transparent lg:px-10 lg:py-10 lg:shadow-none">
            <div className="mx-auto w-full max-w-[420px]">
              {/* Desktop Heading */}
              <div className="mb-6 hidden lg:block">
                <h1 className="text-[26px] font-extrabold tracking-[-0.03em] text-foreground">
                  {pageHeading}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {pageSubtitle}
                </p>
              </div>

              <div className="lg:rounded-[20px] lg:border lg:border-border/80 lg:bg-card lg:p-6 lg:shadow-sm">
                {/* Mode Segmented Control or Back Link */}
                {mode === "forgot" ? (
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="touch-target mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kembali ke halaman masuk</span>
                  </button>
                ) : (
                  <div
                    role="tablist"
                    aria-label="Pilih mode autentikasi"
                    className="mb-5 grid grid-cols-2 rounded-[12px] bg-secondary p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "login"}
                      onClick={() => switchMode("login")}
                      className={cn(
                        "touch-target min-h-[40px] rounded-[9px] text-[13.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        mode === "login"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "register"}
                      onClick={() => switchMode("register")}
                      className={cn(
                        "touch-target min-h-[40px] rounded-[9px] text-[13.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        mode === "register"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Daftar Tenant
                    </button>
                  </div>
                )}

                {statusMessage && (
                  <div
                    role={statusMessage.type === "error" ? "alert" : "status"}
                    className={cn(
                      "alert mb-4 items-start",
                      statusMessage.type === "error"
                        ? "alert-error"
                        : "alert-ok"
                    )}
                  >
                    {statusMessage.type === "error" ? (
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[13px] leading-snug">
                      {statusMessage.text}
                    </span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "register" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="businessName">
                        Nama Usaha / Merchant
                      </Label>
                      <Input
                        id="businessName"
                        autoComplete="organization"
                        placeholder="Contoh: Studio Snap Jakarta"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        className="h-11 rounded-[10px] text-base sm:text-sm"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      inputMode="email"
                      required
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="owner@studio.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 rounded-[10px] text-base sm:text-sm"
                    />
                  </div>

                  {mode !== "forgot" && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="password">Password</Label>
                        {mode === "login" && (
                          <button
                            type="button"
                            className="touch-target text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => switchMode("forgot")}
                          >
                            Lupa password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={6}
                          autoComplete={
                            mode === "login"
                              ? "current-password"
                              : "new-password"
                          }
                          aria-describedby={
                            mode === "register" ? "password-hint" : undefined
                          }
                          placeholder="Minimal 6 karakter"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="h-11 rounded-[10px] pr-11 text-base sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword
                              ? "Sembunyikan password"
                              : "Tampilkan password"
                          }
                          aria-pressed={showPassword}
                          className="touch-target absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[10px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {mode === "register" && (
                        <p
                          id="password-hint"
                          className="text-xs text-muted-foreground"
                        >
                          Minimal 6 karakter.
                        </p>
                      )}
                    </div>
                  )}

                  {mode === "login" && (
                    <label className="touch-target flex min-h-[36px] cursor-pointer items-center gap-2.5 py-1 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-input accent-[#6000ff]"
                      />
                      <span>Ingat email saya (Remember me)</span>
                    </label>
                  )}

                  {mode === "register" && (
                    <div className="space-y-3 rounded-[12px] border border-border/80 bg-secondary/60 px-3 py-3">
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground">
                        <input
                          type="checkbox"
                          checked={ageConfirmed}
                          onChange={(e) => setAgeConfirmed(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-[#6000ff]"
                        />
                        <span>
                          Saya berusia minimal 18 tahun dan berwenang mewakili
                          usaha ini.
                        </span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-foreground">
                        <input
                          type="checkbox"
                          checked={legalAccepted}
                          onChange={(e) => setLegalAccepted(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-[#6000ff]"
                        />
                        <span>
                          Saya telah membaca dan menyetujui{" "}
                          {LEGAL_DOCUMENTS.map((doc, index) => (
                            <span key={doc.slug}>
                              {index > 0
                                ? index === LEGAL_DOCUMENTS.length - 1
                                  ? ", dan "
                                  : ", "
                                : ""}
                              <Link
                                href={doc.href}
                                target="_blank"
                                rel="noreferrer"
                                className="font-semibold text-primary underline-offset-4 hover:underline"
                              >
                                {doc.title}
                              </Link>
                            </span>
                          ))}
                          .
                        </span>
                      </label>
                    </div>
                  )}

                  {turnstileSiteKey && (
                    <div className="flex flex-col items-center gap-2 pt-1">
                      <Turnstile
                        ref={turnstileRef}
                        siteKey={turnstileSiteKey}
                        onSuccess={(token) => {
                          setCaptchaToken(token);
                          setTurnstileFailed(false);
                        }}
                        onExpire={() => {
                          setCaptchaToken(null);
                          turnstileRef.current?.reset();
                        }}
                        onError={(code) => {
                          setCaptchaToken(null);
                          setTurnstileFailed(true);
                          const msg = `Turnstile gagal dimuat (kode: ${code}). Pastikan domain ini (mis. localhost) terdaftar di Allowed Hostnames Cloudflare Turnstile.`;
                          setStatusMessage({ type: "error", text: msg });
                          showToast(msg, "error");
                        }}
                        options={{
                          theme: turnstileTheme,
                          size: "flexible",
                          refreshExpired: "auto",
                        }}
                      />
                      {turnstileFailed && (
                        <button
                          type="button"
                          onClick={resetCaptcha}
                          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Muat ulang verifikasi
                        </button>
                      )}
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="h-12 w-full rounded-[12px] text-[15px] font-semibold"
                    disabled={
                      loading ||
                      (Boolean(turnstileSiteKey) && !captchaToken) ||
                      (mode === "register" && (!ageConfirmed || !legalAccepted))
                    }
                  >
                    {loading
                      ? "Memproses..."
                      : mode === "login"
                        ? "Masuk ke Dashboard"
                        : mode === "register"
                          ? "Daftar & Buat Tenant"
                          : "Kirim Link Reset Password"}
                  </Button>
                </form>

                {/* {mode !== "forgot" && (
                  <>
                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-border" />
                      <span className="text-xs text-muted-foreground">atau</span>
                      <div className="h-px flex-1 bg-border" />
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 w-full rounded-[12px] text-[14px] font-semibold"
                      disabled={googleLoading}
                      onClick={handleGoogleLogin}
                    >
                      <svg
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          fill="#EA4335"
                        />
                      </svg>
                      {googleLoading
                        ? "Mengalihkan ke Google..."
                        : "Masuk dengan Google"}
                    </Button>
                  </>
                )} */}
              </div>

              <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
                <Link href="/legal" className="font-semibold text-primary underline-offset-4 hover:underline">
                  Dokumen hukum
                </Link>
                {" · "}
                <Link href="/legal/terms" className="underline-offset-4 hover:underline">
                  Syarat
                </Link>
                {" · "}
                <Link href="/legal/privacy" className="underline-offset-4 hover:underline">
                  Privasi
                </Link>
                {" · "}
                <Link href="/legal/cookies" className="underline-offset-4 hover:underline">
                  Cookie
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
