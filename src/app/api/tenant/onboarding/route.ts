import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { provisionFirstTenantForUser } from "@/lib/dashboardAuth";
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
      businessName?: string;
      acceptedLegalVersion?: string;
      ageConfirmed?: boolean;
    };

    const submittedAcceptance =
      body.acceptedLegalVersion === LEGAL_VERSION && body.ageConfirmed === true;

    if (!hasCurrentLegalAcceptance(user.user_metadata) && submittedAcceptance) {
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

    if (!hasCurrentLegalAcceptance(user.user_metadata) && !submittedAcceptance) {
      const admin = createSupabaseAdminClient();
      const { data: membershipRows, error: membershipError } = await admin
        .from("tenant_members")
        .select("tenant_id")
        .eq("user_id", user.id)
        .limit(1);

      if (membershipError) {
        return NextResponse.json(
          { error: membershipError.message },
          { status: 500 }
        );
      }

      if (!membershipRows || membershipRows.length === 0) {
        return NextResponse.json(
          {
            error:
              "Setujui dokumen hukum dan konfirmasi usia sebelum membuat akun tenant.",
          },
          { status: 403 }
        );
      }
    }

    const membership = await provisionFirstTenantForUser({
      userId: user.id,
      email: user.email,
      businessName: body.businessName,
    });

    return NextResponse.json({
      tenant: membership.tenant,
      role: membership.role,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to provision tenant",
      },
      { status: 500 }
    );
  }
}
