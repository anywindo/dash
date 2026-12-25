"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Check, MonitorSmartphone, QrCode, Wrench } from "lucide-react";

const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

const HIGHLIGHTS = [
  {
    icon: MonitorSmartphone,
    title: "Status mesin dan kertas",
    body: "Pantau heartbeat, kertas cetak, dan lisensi tiap kiosk dari satu layar.",
  },
  {
    icon: QrCode,
    title: "Pembayaran dengan server key sendiri",
    body: "Server key Midtrans dienkripsi di server dan hanya bisa ditulis.",
  },
  {
    icon: Wrench,
    title: "Kendali jarak jauh",
    body: "Mode maintenance, sesi gratis, dan unbind tanpa mendatangi mesin.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [password, setPassword] = useState("");
  const [turnstileTheme, setTurnstileTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const savedEmail = window.localStorage.getItem("ibooth_dash_remember_email");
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
  const [businessName, setBusinessName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const turnstileRef = useRef<TurnstileInstance | null>(null);

  function resetCaptcha() {
    setCaptchaToken(null);
    setTurnstileFailed(false);
    turnstileRef.current?.reset();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (turnstileSiteKey && !captchaToken) {
      setError(
        "Silakan selesaikan verifikasi keamanan (Turnstile) terlebih dahulu."
      );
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
        setMessage(
          "Link reset password telah dikirim ke email Anda. Silakan cek kotak masuk atau folder spam."
        );
        return;
      }

      if (mode === "register") {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              business_name: businessName.trim() || undefined,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            ...(activeToken ? { captchaToken: activeToken } : {}),
          },
        });

        if (signUpErr) throw signUpErr;

        if (!data.session) {
          resetCaptcha();
          setMessage(
            "Akun berhasil dibuat. Silakan cek email Anda untuk konfirmasi sebelum masuk."
          );
          setMode("login");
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
          window.localStorage.setItem("ibooth_dash_remember_email", email.trim());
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
      setError(err instanceof Error ? err.message : "Autentikasi gagal");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setGoogleLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk dengan Google");
      setGoogleLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 lg:grid-cols-[1.02fr_0.98fr]">
        {/* Brand panel — dusk sky, real product assets */}
        <aside className="relative hidden overflow-hidden bg-[#0b1730] lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mainsite_bg.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080d20] via-[#0b1428]/75 to-[#0b1428]/20"
          />
          <div className="relative z-10 flex h-full flex-col justify-between p-10 text-white">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="iBooth"
                className="h-9 w-auto"
              />
              <span className="text-xs font-bold uppercase tracking-wider text-white/75">
                Dash
              </span>
            </div>

            <div className="space-y-8">
              <div className="space-y-3">
                <h2 className="max-w-[16ch] text-4xl font-extrabold leading-[1.05] tracking-[-0.03em]">
                  Satu dashboard untuk semua mesin iBooth.
                </h2>
                <p className="max-w-[46ch] text-[15px] leading-relaxed text-white/75">
                  Harga sesi, pembayaran, dan status perangkat kiosk dalam
                  satu tempat.
                </p>
              </div>

              <ul className="space-y-4 border-t border-white/15 pt-6">
                {HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.title} className="flex gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-white/85">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-bold">{item.title}</p>
                        <p className="text-[13px] leading-relaxed text-white/65">
                          {item.body}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <p className="text-xs text-white/50">
              iBooth — photobooth kiosk control
            </p>
          </div>
        </aside>

        {/* Form panel */}
        <section className="relative flex flex-col justify-center px-4 py-10 sm:px-8">
          <div className="absolute right-4 top-4 sm:right-8 sm:top-6">
            <ThemeToggle />
          </div>
          <div className="mx-auto w-full max-w-md">
            <div className="mb-6 flex items-center gap-2.5 lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/favicon-96x96.png"
                alt=""
                aria-hidden="true"
                className="h-[30px] w-[30px] rounded-[8px] object-contain"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ibootlogo-cb.png" alt="iBooth" className="h-6 w-auto dark:hidden" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ibootlogo-w.png" alt="iBooth" className="hidden h-6 w-auto dark:block" />
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Dash
              </span>
            </div>

            <div className="mb-5">
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-foreground">
                {mode === "login"
                  ? "Masuk ke iBooth Dash"
                  : mode === "register"
                    ? "Daftar akun tenant"
                    : "Reset password"}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {mode === "login"
                  ? "Pantau mesin photobooth, harga sesi, dan transaksi."
                  : mode === "register"
                    ? "Buat akun pemilik untuk langsung menyiapkan tenant pertama."
                    : "Masukkan email terdaftar untuk menerima link atur ulang password."}
              </p>
            </div>

            <Card>
              <CardHeader className="sr-only">
                <CardTitle>
                  {mode === "login" ? "Masuk Pemilik Mesin" : "Daftar Akun Tenant"}
                </CardTitle>
                <CardDescription>
                  {mode === "login"
                    ? "Pantau mesin photobooth, harga sesi, dan transaksi."
                    : "Buat akun pemilik untuk langsung menyiapkan tenant pertama."}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 pt-5">
                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "register" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="businessName">Nama Usaha / Merchant</Label>
                      <Input
                        id="businessName"
                        placeholder="Contoh: Studio Snap Jakarta"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="owner@studio.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  {mode !== "forgot" && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="password">Password</Label>
                        {mode === "login" && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                            onClick={() => {
                              setError(null);
                              setMessage(null);
                              setMode("forgot");
                              resetCaptcha();
                            }}
                          >
                            Lupa password?
                          </button>
                        )}
                      </div>
                      <Input
                        id="password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete={
                          mode === "login" ? "current-password" : "new-password"
                        }
                        placeholder="Minimal 6 karakter"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                  )}

                  {mode === "login" && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-input accent-[#6000ff]"
                      />
                      <span>Ingat email saya (Remember me)</span>
                    </label>
                  )}

                  {turnstileSiteKey && (
                    <div className="flex flex-col items-center gap-2 pt-1">
                      <Turnstile
                        ref={turnstileRef}
                        siteKey={turnstileSiteKey}
                        onSuccess={(token) => {
                          setCaptchaToken(token);
                          setTurnstileFailed(false);
                          setError(null);
                        }}
                        onExpire={() => {
                          setCaptchaToken(null);
                          turnstileRef.current?.reset();
                        }}
                        onError={(code) => {
                          setCaptchaToken(null);
                          setTurnstileFailed(true);
                          setError(
                            `Turnstile gagal dimuat (kode: ${code}). Pastikan domain ini (mis. localhost) terdaftar di Allowed Hostnames Cloudflare Turnstile.`
                          );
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

                  {error && (
                    <div className="alert alert-error text-xs">{error}</div>
                  )}

                  {message && (
                    <div className="alert alert-ok text-xs">{message}</div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      loading || (Boolean(turnstileSiteKey) && !captchaToken)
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

                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">atau</span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={googleLoading}
                  onClick={handleGoogleLogin}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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

                <div className="mt-4 text-center text-xs text-muted-foreground">
                  {mode === "login" ? (
                    <>
                      Belum punya akun?{" "}
                      <button
                        type="button"
                        className="font-semibold text-primary underline-offset-4 hover:underline"
                        onClick={() => {
                          setError(null);
                          setMessage(null);
                          setMode("register");
                          resetCaptcha();
                        }}
                      >
                        Daftar Tenant Baru
                      </button>
                    </>
                  ) : (
                    <>
                      {mode === "forgot" ? "Ingat password Anda? " : "Sudah punya akun? "}
                      <button
                        type="button"
                        className="font-semibold text-primary underline-offset-4 hover:underline"
                        onClick={() => {
                          setError(null);
                          setMessage(null);
                          setMode("login");
                          resetCaptcha();
                        }}
                      >
                        {mode === "forgot" ? "Kembali ke halaman masuk" : "Masuk"}
                      </button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>

            <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Server key Midtrans terenkripsi AES-256-GCM
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
