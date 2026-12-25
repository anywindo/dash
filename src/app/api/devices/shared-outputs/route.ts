import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { validateSharedOutputPayload } from "@/lib/r2";
import type { SharedOutput } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
      [key: string]: unknown;
    };

    const auth = await authenticateKioskDevice(
      req,
      body.deviceId,
      body.tenantId
    );
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const validated = validateSharedOutputPayload(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const payload = validated.data;

    const { data: output, error } = await auth.admin
      .from("shared_outputs")
      .upsert(
        {
          tenant_id: auth.tenant.id,
          device_id: auth.device.id,
          session_id: payload.sessionId,
          template_name: payload.templateName,
          share_url: payload.shareUrl,
          manifest_url: payload.manifestUrl,
          strip_url: payload.stripUrl,
          live_video_url: payload.liveVideoUrl,
          live_reel_url: payload.liveReelUrl,
          loop_gif_url: payload.loopGifUrl,
          photo_urls: payload.photoUrls,
          r2_keys: payload.r2Keys,
          total_size_bytes: payload.totalSizeBytes,
          expires_at: payload.expiresAt,
        },
        { onConflict: "tenant_id,session_id" }
      )
      .select("*")
      .single<SharedOutput>();

    if (error || !output) {
      return NextResponse.json(
        { error: error?.message || "Gagal menyimpan data output" },
        { status: 500 }
      );
    }

    return NextResponse.json({ output }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal mencatat output bersama",
      },
      { status: 500 }
    );
  }
}
