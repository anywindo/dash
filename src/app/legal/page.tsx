import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCUMENTS, LEGAL_EFFECTIVE_LABEL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Dokumen Hukum — iBooth Dash",
  description:
    "Syarat dan ketentuan, kebijakan privasi, kebijakan cookie, dan perjanjian pemrosesan data untuk akun tenant iBooth.",
};

export default function LegalIndexPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em] text-foreground">
          Dokumen hukum akun tenant
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Dokumen ini wajib dibaca dan disetujui sebelum pendaftaran akun tenant.
          Berlaku sejak {LEGAL_EFFECTIVE_LABEL}.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {LEGAL_DOCUMENTS.map((doc) => (
          <Link
            key={doc.slug}
            href={doc.href}
            className="rounded-[16px] border border-border/80 bg-card px-4 py-4 transition-colors hover:border-primary/40"
          >
            <p className="m-0 text-sm font-bold text-foreground">{doc.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {doc.summary}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
