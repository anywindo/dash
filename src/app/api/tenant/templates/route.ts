import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uploadFrameToCloudinary } from "@/lib/cloudinary";
import { validateTemplatePayload } from "@/lib/templates";
import { queueTemplateSyncForTenantDevices } from "@/lib/templateSync";
import type { TenantTemplate } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET() {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("tenant_templates")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ templates: (data ?? []) as TenantTemplate[] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const rawBody = await request.json().catch(() => null);
    const validated = validateTemplatePayload(rawBody);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    let frameImageUrl = validated.data.frame_image_url;
    if (frameImageUrl && frameImageUrl.startsWith("data:image/")) {
      frameImageUrl = await uploadFrameToCloudinary(
        frameImageUrl,
        `ibooth/tenant-templates/${ctx.tenant.id}`
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: created, error } = await admin
      .from("tenant_templates")
      .insert({
        ...validated.data,
        frame_image_url: frameImageUrl,
        tenant_id: ctx.tenant.id,
        created_by: ctx.user.id,
      })
      .select("*")
      .single<TenantTemplate>();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Gagal menyimpan template lokal." },
        { status: 500 }
      );
    }

    try {
      await queueTemplateSyncForTenantDevices(admin, {
        tenantId: ctx.tenant.id,
        createdBy: ctx.user.id,
      });
    } catch {
      // Non-fatal: manual sync remains available
    }

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
