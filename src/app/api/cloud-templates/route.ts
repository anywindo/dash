import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uploadFrameToCloudinary } from "@/lib/cloudinary";
import { ensureUserProfile, validateTemplatePayload } from "@/lib/templates";
import type { CloudTemplate } from "@/types/database";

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
      .from("templates")
      .select("*")
      .eq("owner_id", ctx.user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ templates: (data ?? []) as CloudTemplate[] });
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

    const rawBody = await request.json().catch(() => null);
    const validated = validateTemplatePayload(rawBody);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    let frameImageUrl = validated.data.frame_image_url;
    if (frameImageUrl && frameImageUrl.startsWith("data:image/")) {
      frameImageUrl = await uploadFrameToCloudinary(
        frameImageUrl,
        `ibooth/templates/${ctx.user.id}`
      );
    }

    const admin = createSupabaseAdminClient();
    await ensureUserProfile(admin, ctx.user);

    const { data: created, error } = await admin
      .from("templates")
      .insert({
        owner_id: ctx.user.id,
        name: validated.data.name,
        description: validated.data.description || null,
        preset_id: validated.data.preset_id,
        dpi: validated.data.dpi,
        width: validated.data.width,
        height: validated.data.height,
        slots: validated.data.slots,
        frame_image_url: frameImageUrl,
        tags: validated.data.tags,
        theme: validated.data.theme,
        color_style: validated.data.color_style,
      })
      .select("*")
      .single<CloudTemplate>();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Gagal menyimpan template cloud." },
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
