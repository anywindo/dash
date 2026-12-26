import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LEGAL_DOCUMENTS } from "@/lib/legal";

export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border/80 bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/login" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="iBooth" className="h-7 w-auto" />
            <span className="text-sm font-bold text-foreground">Dokumen Hukum</span>
          </Link>
          <ThemeToggle className="h-9 w-9" />
        </div>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        {children}
        <footer className="flex flex-wrap gap-x-4 gap-y-2 pb-6 text-xs text-muted-foreground">
          <Link href="/legal" className="hover:text-foreground">
            Semua dokumen
          </Link>
          {LEGAL_DOCUMENTS.map((doc) => (
            <Link key={doc.slug} href={doc.href} className="hover:text-foreground">
              {doc.title}
            </Link>
          ))}
          <Link href="/login" className="hover:text-foreground">
            Kembali ke masuk
          </Link>
        </footer>
      </main>
    </div>
  );
}
