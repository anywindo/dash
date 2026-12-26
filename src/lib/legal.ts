export const LEGAL_VERSION = "2026-12-26";
export const LEGAL_EFFECTIVE_LABEL = "26 Desember 2026";

export const LEGAL_OPERATOR = {
  name: "iBooth",
  affiliation: "arwndoprtma.space",
  website: "https://arwndoprtma.space",
  service: "iBooth Dash",
  serviceUrl: "https://dash.ibooth.arwndoprtma.space",
} as const;

export const LEGAL_DOCUMENTS = [
  {
    slug: "terms",
    href: "/legal/terms",
    title: "Syarat & Ketentuan",
    summary: "Aturan akun tenant, penggunaan layanan, dan tanggung jawab usaha.",
  },
  {
    slug: "privacy",
    href: "/legal/privacy",
    title: "Kebijakan Privasi",
    summary: "Data yang diproses, tujuan, penyimpanan, dan hak Anda.",
  },
  {
    slug: "cookies",
    href: "/legal/cookies",
    title: "Kebijakan Cookie",
    summary: "Cookie dan penyimpanan lokal yang dipakai untuk masuk dan keamanan.",
  },
  {
    slug: "data-processing",
    href: "/legal/data-processing",
    title: "Perjanjian Pemrosesan Data",
    summary: "Peran tenant dan iBooth atas data tamu photobooth.",
  },
] as const;

export type LegalDocumentSlug = (typeof LEGAL_DOCUMENTS)[number]["slug"];

export function isLegalDocumentSlug(value: string): value is LegalDocumentSlug {
  return LEGAL_DOCUMENTS.some((doc) => doc.slug === value);
}

export function hasCurrentLegalAcceptance(
  metadata: Record<string, unknown> | null | undefined
): boolean {
  if (!metadata) return false;
  return (
    metadata.legal_version === LEGAL_VERSION &&
    typeof metadata.legal_accepted_at === "string" &&
    metadata.legal_accepted_at.length > 0 &&
    metadata.legal_age_confirmed === true
  );
}

export function legalAcceptanceMetadata(): Record<string, unknown> {
  return {
    legal_version: LEGAL_VERSION,
    legal_accepted_at: new Date().toISOString(),
    legal_documents: LEGAL_DOCUMENTS.map((doc) => doc.slug),
    legal_age_confirmed: true,
  };
}
