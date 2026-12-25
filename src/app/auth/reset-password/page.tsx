"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { showToast } from "@/components/ui/toast";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (password.length < 6) {
      const msg = "Password minimal 6 karakter.";
      showToast(msg, "error");
      return;
    }
    if (password !== confirmPassword) {
      const msg = "Konfirmasi password tidak cocok.";
      showToast(msg, "error");
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;

      const okMsg = "Password berhasil diperbarui. Mengalihkan ke dashboard...";
      showToast(okMsg, "success");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memperbarui password";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="absolute right-4 top-4 sm:right-8 sm:top-6">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md">
        <div className="mb-5">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-foreground">
            Atur Ulang Password
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Masukkan password baru untuk akun iBooth Dash Anda.
          </p>
        </div>

        <Card>
          <CardHeader className="sr-only">
            <CardTitle>Atur Ulang Password</CardTitle>
            <CardDescription>
              Masukkan password baru untuk akun iBooth Dash Anda.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="newPassword">Password Baru</Label>
                <Input
                  id="newPassword"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Konfirmasi Password Baru</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Ulangi password baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Menyimpan..." : "Simpan Password Baru"}
              </Button>
            </form>

            <div className="mt-4 text-center text-xs text-muted-foreground">
              <Link
                href="/login"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Kembali ke halaman masuk
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
