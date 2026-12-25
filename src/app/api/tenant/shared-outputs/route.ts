import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SharedOutput } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const deviceId = searchParams.get("deviceId")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "all";
    const queryText = searchParams.get("q")?.trim().toLowerCase() || "";

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("shared_outputs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(500);

    if (deviceId && deviceId !== "all") {
      query = query.eq("device_id", deviceId);
    }

    const nowIso = new Date().toISOString();
    if (status === "active") {
      query = query.gt("expires_at", nowIso);
    } else if (status === "expired") {
      query = query.lte("expires_at", nowIso);
    }

    const { data, error } = await query.returns<SharedOutput[]>();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let outputs = data ?? [];
    if (queryText) {
      outputs = outputs.filter(
        (item) =>
          item.template_name.toLowerCase().includes(queryText) ||
          item.session_id.toLowerCase().includes(queryText)
      );
    }

    return NextResponse.json({ outputs });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar output foto",
      },
      { status: 500 }
    );
  }
}
