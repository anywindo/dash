import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  deleteFrameFromCloudinary,
  uploadFrameToCloudinary,
} from "@/lib/cloudinary";
import { validateTemplatePayload } from "@/lib/templates";
import { queueTemplateSyncForTenantDevices } from "@/lib/templateSync";
import type { TenantTemplate } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("tenant_templates")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<TenantTemplate>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json(
        { error: "Template tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ template: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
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
      .from("tenant_templates")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<TenantTemplate>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Template tidak ditemukan." },
        { status: 404 }
      );
    }

    const rawBody = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json(
        { error: "Payload tidak valid." },
        { status: 400 }
      );
    }

    // Support partial updates (e.g. toggling sync_mode / target_device_ids) by merging with existing
    const merged = {
      name: rawBody.name ?? existing.name,
      description: rawBody.description ?? existing.description,
      preset_id: rawBody.preset_id ?? rawBody.presetId ?? existing.preset_id,
      dpi: rawBody.dpi ?? existing.dpi,
      width: rawBody.width ?? existing.width,
      height: rawBody.height ?? existing.height,
      bleed: rawBody.bleed ?? existing.bleed,
      background_color:
        rawBody.background_color ??
        rawBody.backgroundColor ??
        existing.background_color,
      slots: rawBody.slots ?? existing.slots,
      layers: rawBody.layers ?? existing.layers,
      frame_image_url:
        rawBody.frame_image_url !== undefined
          ? rawBody.frame_image_url
          : rawBody.frameImage !== undefined
            ? rawBody.frameImage
            : existing.frame_image_url,
      tags: rawBody.tags ?? existing.tags,
      theme: rawBody.theme ?? existing.theme,
      color_style:
        rawBody.color_style ?? rawBody.colorStyle ?? existing.color_style,
      is_active: rawBody.is_active ?? existing.is_active,
      sync_mode: rawBody.sync_mode ?? existing.sync_mode,
      target_device_ids:
        rawBody.target_device_ids ?? existing.target_device_ids,
    };

    const validated = validateTemplatePayload(merged);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    let nextFrameUrl = validated.data.frame_image_url;
    if (nextFrameUrl && nextFrameUrl.startsWith("data:image/")) {
      nextFrameUrl = await uploadFrameToCloudinary(
        nextFrameUrl,
        `ibooth/tenant-templates/${ctx.tenant.id}`
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("tenant_templates")
      .update({
        ...validated.data,
        frame_image_url: nextFrameUrl,
      })
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .select("*")
      .single<TenantTemplate>();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: updateError?.message || "Gagal memperbarui template." },
        { status: 500 }
      );
    }

    if (
      existing.frame_image_url &&
      existing.frame_image_url !== nextFrameUrl
    ) {
      void deleteFrameFromCloudinary(existing.frame_image_url);
    }

    try {
      await queueTemplateSyncForTenantDevices(admin, {
        tenantId: ctx.tenant.id,
        createdBy: ctx.user.id,
      });
    } catch {
      // Non-fatal
    }

    return NextResponse.json({ template: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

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
      .from("tenant_templates")
      .select("id, frame_image_url")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<{ id: string; frame_image_url: string | null }>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Template tidak ditemukan." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await admin
      .from("tenant_templates")
      .delete()
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    if (existing.frame_image_url) {
      void deleteFrameFromCloudinary(existing.frame_image_url);
    }

    try {
      await queueTemplateSyncForTenantDevices(admin, {
        tenantId: ctx.tenant.id,
        createdBy: ctx.user.id,
      });
    } catch {
      // Non-fatal
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
