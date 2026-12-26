import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  LEGAL_VERSION,
  hasCurrentLegalAcceptance,
  legalAcceptanceMetadata,
} from "@/lib/legal";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      acceptedLegalVersion?: string;
      ageConfirmed?: boolean;
    };

    if (
      body.acceptedLegalVersion !== LEGAL_VERSION ||
      body.ageConfirmed !== true
    ) {
      return NextResponse.json(
        { error: "Persetujuan dokumen hukum dan konfirmasi usia wajib diisi." },
        { status: 400 }
      );
    }

    if (!hasCurrentLegalAcceptance(user.user_metadata)) {
      const { error: updateError } = await supabase.auth.updateUser({
        data: legalAcceptanceMetadata(),
      });
      if (updateError) {
        return NextResponse.json(
          { error: updateError.message || "Gagal menyimpan persetujuan" },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ ok: true, legalVersion: LEGAL_VERSION });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal menyimpan persetujuan",
      },
      { status: 500 }
    );
  }
}
