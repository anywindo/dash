import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  deleteFrameFromCloudinary,
  uploadFrameToCloudinary,
} from "@/lib/cloudinary";
import { validateTemplatePayload } from "@/lib/templates";
import type { CloudTemplate } from "@/types/database";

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
      .from("templates")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .maybeSingle<CloudTemplate>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json(
        { error: "Template cloud tidak ditemukan." },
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

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchError } = await admin
      .from("templates")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .maybeSingle<CloudTemplate>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Template cloud tidak ditemukan atau bukan milik Anda." },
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

    const merged = {
      name: rawBody.name ?? existing.name,
      description: rawBody.description ?? existing.description ?? "",
      preset_id: rawBody.preset_id ?? rawBody.presetId ?? existing.preset_id,
      dpi: rawBody.dpi ?? existing.dpi,
      width: rawBody.width ?? existing.width,
      height: rawBody.height ?? existing.height,
      slots: rawBody.slots ?? existing.slots,
      frame_image_url:
        rawBody.frame_image_url !== undefined
          ? rawBody.frame_image_url
          : rawBody.frameImage !== undefined
            ? rawBody.frameImage
            : existing.frame_image_url,
      tags: rawBody.tags ?? existing.tags ?? [],
      theme: rawBody.theme ?? existing.theme ?? "General",
      color_style:
        rawBody.color_style ??
        rawBody.colorStyle ??
        existing.color_style ??
        "Light",
    };

    const validated = validateTemplatePayload(merged);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    let nextFrameUrl = validated.data.frame_image_url;
    if (nextFrameUrl && nextFrameUrl.startsWith("data:image/")) {
      nextFrameUrl = await uploadFrameToCloudinary(
        nextFrameUrl,
        `ibooth/templates/${ctx.user.id}`
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("templates")
      .update({
        name: validated.data.name,
        description: validated.data.description || null,
        preset_id: validated.data.preset_id,
        dpi: validated.data.dpi,
        width: validated.data.width,
        height: validated.data.height,
        slots: validated.data.slots,
        frame_image_url: nextFrameUrl,
        tags: validated.data.tags,
        theme: validated.data.theme,
        color_style: validated.data.color_style,
      })
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .select("*")
      .single<CloudTemplate>();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: updateError?.message || "Gagal memperbarui template cloud." },
        { status: 500 }
      );
    }

    if (
      existing.frame_image_url &&
      existing.frame_image_url !== nextFrameUrl
    ) {
      void deleteFrameFromCloudinary(existing.frame_image_url);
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

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchError } = await admin
      .from("templates")
      .select("id, frame_image_url")
      .eq("id", id)
      .eq("owner_id", ctx.user.id)
      .maybeSingle<{ id: string; frame_image_url: string | null }>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Template cloud tidak ditemukan." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await admin
      .from("templates")
      .delete()
      .eq("id", id)
      .eq("owner_id", ctx.user.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    if (existing.frame_image_url) {
      void deleteFrameFromCloudinary(existing.frame_image_url);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
