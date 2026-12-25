import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ensureUserProfile } from "@/lib/templates";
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
    const { data: localTpl, error: fetchErr } = await admin
      .from("tenant_templates")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<TenantTemplate>();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!localTpl) {
      return NextResponse.json(
        { error: "Template lokal tidak ditemukan." },
        { status: 404 }
      );
    }

    await ensureUserProfile(admin, ctx.user);

    const { data: created, error: insertErr } = await admin
      .from("templates")
      .insert({
        owner_id: ctx.user.id,
        name: localTpl.name,
        description: localTpl.description || null,
        preset_id: localTpl.preset_id,
        dpi: localTpl.dpi,
        width: localTpl.width,
        height: localTpl.height,
        slots: localTpl.slots,
        frame_image_url: localTpl.frame_image_url,
        tags: localTpl.tags,
        theme: localTpl.theme,
        color_style: localTpl.color_style,
      })
      .select("*")
      .single<CloudTemplate>();

    if (insertErr || !created) {
      return NextResponse.json(
        { error: insertErr?.message || "Gagal mempublikasikan template ke cloud." },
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
