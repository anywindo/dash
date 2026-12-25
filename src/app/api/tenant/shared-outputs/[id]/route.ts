import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { deleteSharedOutputFromR2, isR2Configured } from "@/lib/r2";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SharedOutput } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    const { data: existing, error: fetchError } = await admin
      .from("shared_outputs")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<SharedOutput>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Output foto tidak ditemukan" },
        { status: 404 }
      );
    }

    if (!isR2Configured()) {
      return NextResponse.json(
        {
          error:
            "Konfigurasi Cloudflare R2 belum lengkap di server (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).",
        },
        { status: 503 }
      );
    }

    const r2Result = await deleteSharedOutputFromR2(
      existing.session_id,
      existing.r2_keys
    );

    const { error: deleteError } = await admin
      .from("shared_outputs")
      .delete()
      .eq("id", existing.id)
      .eq("tenant_id", ctx.tenant.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    return NextResponse.json({
      deleted: true,
      id: existing.id,
      sessionId: existing.session_id,
      deletedObjectsCount: r2Result.deletedKeys.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menghapus output foto dari Cloudflare R2",
      },
      { status: 500 }
    );
  }
}
