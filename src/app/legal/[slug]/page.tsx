import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalDocumentView } from "@/components/legal/legal-document-view";
import { getLegalDocument } from "@/content/legal-documents";
import { LEGAL_DOCUMENTS, isLegalDocumentSlug } from "@/lib/legal";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isLegalDocumentSlug(slug)) {
    return { title: "Dokumen tidak ditemukan — iBooth Dash" };
  }
  const document = getLegalDocument(slug);
  return {
    title: `${document.title} — iBooth Dash`,
    description: document.description,
  };
}

export default async function LegalDocumentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isLegalDocumentSlug(slug)) notFound();
  return <LegalDocumentView document={getLegalDocument(slug)} />;
}
