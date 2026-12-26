import Link from "next/link";
import type { LegalDocumentContent } from "@/content/legal-documents";
import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "@/lib/legal";

export function LegalDocumentView({
  document,
}: {
  document: LegalDocumentContent;
}) {
  return (
    <article className="rounded-[20px] border border-border/80 bg-card px-5 py-6 shadow-sm sm:px-8 sm:py-8">
      <p className="m-0 text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
        Versi {LEGAL_VERSION}
      </p>
      <h1 className="mt-2 text-[28px] font-extrabold tracking-[-0.03em] text-foreground">
        {document.title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {document.description}
      </p>

      <div className="mt-8 flex flex-col gap-7">
        {document.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="m-0 text-base font-bold text-foreground">
              {section.heading}
            </h2>
            {section.paragraphs?.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-2 text-sm leading-relaxed text-muted-foreground"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <nav
        aria-label="Dokumen hukum lainnya"
        className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-4 text-sm"
      >
        {LEGAL_DOCUMENTS.filter((item) => item.slug !== document.slug).map(
          (item) => (
            <Link
              key={item.slug}
              href={item.href}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              {item.title}
            </Link>
          )
        )}
      </nav>
    </article>
  );
}
