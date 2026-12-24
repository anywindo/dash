import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { provisionFirstTenantForUser } from "@/lib/dashboardAuth";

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
    };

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
