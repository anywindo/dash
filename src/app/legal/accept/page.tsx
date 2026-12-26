"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "@/lib/legal";

export default function LegalAcceptPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        router.replace("/login");
        return;
      }
      setReady(true);
    });
  }, [router]);

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!ageConfirmed || !legalAccepted) {
      setError("Konfirmasi usia dan persetujuan dokumen wajib dicentang.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/tenant/legal-acceptance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceptedLegalVersion: LEGAL_VERSION,
          ageConfirmed: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan persetujuan");
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan persetujuan");
    } finally {
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <p className="text-sm text-muted-foreground">Memeriksa sesi akun...</p>
    );
  }

  return (
    <form
      onSubmit={handleAccept}
      className="rounded-[20px] border border-border/80 bg-card px-5 py-6 shadow-sm sm:px-8"
    >
      <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.03em] text-foreground">
        Persetujuan dokumen hukum
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Sebelum menggunakan dasbor tenant, konfirmasi usia dan setujui dokumen
        yang berlaku.
      </p>

      <ul className="mt-5 space-y-2 text-sm">
        {LEGAL_DOCUMENTS.map((doc) => (
          <li key={doc.slug}>
            <Link
              href={doc.href}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {doc.title}
            </Link>
          </li>
        ))}
      </ul>

      <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
        <input
          type="checkbox"
          checked={ageConfirmed}
          onChange={(e) => setAgeConfirmed(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-input accent-[#6000ff]"
        />
        <span>Saya berusia minimal 18 tahun dan berwenang mewakili usaha ini.</span>
      </label>

      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
        <input
          type="checkbox"
          checked={legalAccepted}
          onChange={(e) => setLegalAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-input accent-[#6000ff]"
        />
        <span>
          Saya telah membaca dan menyetujui Syarat & Ketentuan, Kebijakan
          Privasi, Kebijakan Cookie, dan Perjanjian Pemrosesan Data.
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        type="submit"
        className="mt-5 h-12 w-full rounded-[12px]"
        disabled={saving || !ageConfirmed || !legalAccepted}
      >
        {saving ? "Menyimpan..." : "Setujui dan lanjutkan"}
      </Button>
    </form>
  );
}
