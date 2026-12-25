import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CloudTemplate, TenantTemplate } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(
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
    const { data: cloudTpl, error: fetchErr } = await admin
      .from("templates")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .maybeSingle<CloudTemplate>();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!cloudTpl) {
      return NextResponse.json(
        { error: "Template cloud tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: created, error: insertErr } = await admin
      .from("tenant_templates")
      .insert({
        tenant_id: ctx.tenant.id,
        created_by: ctx.user.id,
        name: cloudTpl.name,
        description: cloudTpl.description || "",
        preset_id: cloudTpl.preset_id,
        dpi: cloudTpl.dpi,
        width: cloudTpl.width,
        height: cloudTpl.height,
        bleed: 2,
        background_color: "#ffffff",
        slots: Array.isArray(cloudTpl.slots) ? cloudTpl.slots : [],
        layers: [],
        frame_image_url: cloudTpl.frame_image_url,
        tags: Array.isArray(cloudTpl.tags) ? cloudTpl.tags : [],
        theme: cloudTpl.theme || "General",
        color_style: cloudTpl.color_style || "Light",
        is_active: true,
        sync_mode: "all",
        target_device_ids: [],
      })
      .select("*")
      .single<TenantTemplate>();

    if (insertErr || !created) {
      return NextResponse.json(
        { error: insertErr?.message || "Gagal menyalin ke template lokal." },
        { status: 500 }
      );
    }

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
