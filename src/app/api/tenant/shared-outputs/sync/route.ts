import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import {
  getPublicBoothAppUrl,
  getR2ObjectText,
  getR2PublicBaseUrl,
  isR2Configured,
  isValidSessionId,
  listR2ObjectEntriesByPrefix,
  type R2ListedObject,
} from "@/lib/r2";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SharedOutput } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

interface ManifestShape {
  sessionId?: string;
  templateName?: string;
  createdAt?: string;
  expiresAt?: string;
  files?: {
    strip?: string;
    liveVideo?: string;
    liveReel?: string;
    loopGif?: string;
    photos?: string[];
  };
}

function normalizeUrlOrFallback(
  candidate: unknown,
  fallback: string | null
): string | null {
  if (typeof candidate === "string" && /^https?:\/\//i.test(candidate.trim())) {
    return candidate.trim();
  }
  return fallback;
}

export async function POST() {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

    const entries = await listR2ObjectEntriesByPrefix("sessions/");
    const grouped = new Map<string, R2ListedObject[]>();

    for (const entry of entries) {
      const parts = entry.key.split("/");
      if (parts.length < 3 || parts[0] !== "sessions") continue;
      const sessionId = parts[1];
      if (!isValidSessionId(sessionId)) continue;
      const list = grouped.get(sessionId) ?? [];
      list.push(entry);
      grouped.set(sessionId, list);
    }

    const sessionIds = Array.from(grouped.keys());
    const admin = createSupabaseAdminClient();

    if (sessionIds.length === 0) {
      const { data: outputs, error: fetchError } = await admin
        .from("shared_outputs")
        .select("*")
        .eq("tenant_id", ctx.tenant.id)
        .order("created_at", { ascending: false })
        .limit(200)
        .returns<SharedOutput[]>();

      if (fetchError) {
        return NextResponse.json(
          { error: fetchError.message },
          { status: 500 }
        );
      }

      return NextResponse.json({
        syncedCount: 0,
        totalR2Sessions: 0,
        outputs: outputs ?? [],
      });
    }

    const { data: existingRows, error: existingError } = await admin
      .from("shared_outputs")
      .select("session_id")
      .in("session_id", sessionIds);

    if (existingError) {
      return NextResponse.json(
        { error: existingError.message },
        { status: 500 }
      );
    }

    const existingSet = new Set(
      (existingRows ?? []).map((r: { session_id: string }) => r.session_id)
    );
    const untrackedIds = sessionIds.filter((sid) => !existingSet.has(sid));

    const publicBase = getR2PublicBaseUrl();
    const appBase = getPublicBoothAppUrl();

    const rowsToUpsert = await Promise.all(
      untrackedIds.map(async (sessionId) => {
        const objects = grouped.get(sessionId) ?? [];
        const manifestKey = `sessions/${sessionId}/manifest.json`;
        const hasManifest = objects.some((o) => o.key === manifestKey);

        let manifest: ManifestShape | null = null;
        if (hasManifest) {
          try {
            const rawText = await getR2ObjectText(manifestKey);
            if (rawText) {
              manifest = JSON.parse(rawText) as ManifestShape;
            }
          } catch {
            manifest = null;
          }
        }

        const findUrlByName = (predicate: (name: string) => boolean) => {
          const found = objects.find((o) => {
            const fileName = o.key.slice(`sessions/${sessionId}/`.length);
            return predicate(fileName);
          });
          return found ? `${publicBase}/${found.key}` : null;
        };

        const photoUrlsFromKeys = objects
          .filter((o) => {
            const fileName = o.key.slice(`sessions/${sessionId}/`.length);
            return /^photo_\d+\.(jpg|jpeg|png)$/i.test(fileName);
          })
          .sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }))
          .slice(0, 16)
          .map((o) => `${publicBase}/${o.key}`);

        const photoUrls =
          Array.isArray(manifest?.files?.photos) &&
          manifest.files.photos.length > 0
            ? manifest.files.photos
                .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u))
                .slice(0, 16)
            : photoUrlsFromKeys;

        const earliestModifiedMs = objects.reduce((min, o) => {
          if (!o.lastModified) return min;
          const ms = Date.parse(o.lastModified);
          return Number.isFinite(ms) && ms < min ? ms : min;
        }, Number.POSITIVE_INFINITY);

        const createdMs =
          manifest?.createdAt && Number.isFinite(Date.parse(manifest.createdAt))
            ? Date.parse(manifest.createdAt)
            : Number.isFinite(earliestModifiedMs)
              ? earliestModifiedMs
              : Date.now();

        const expiresMs =
          manifest?.expiresAt && Number.isFinite(Date.parse(manifest.expiresAt))
            ? Date.parse(manifest.expiresAt)
            : createdMs + 24 * 60 * 60 * 1000;

        const totalSizeBytes = objects.reduce(
          (sum, o) => sum + (Number(o.size) || 0),
          0
        );

        const templateName =
          typeof manifest?.templateName === "string" &&
          manifest.templateName.trim()
            ? manifest.templateName.trim().slice(0, 120)
            : "iBooth Photo";

        return {
          tenant_id: ctx.tenant.id,
          device_id: null,
          session_id: sessionId,
          template_name: templateName,
          share_url: `${appBase}/s/${sessionId}`,
          manifest_url: hasManifest ? `${publicBase}/${manifestKey}` : null,
          strip_url: normalizeUrlOrFallback(
            manifest?.files?.strip,
            findUrlByName((n) => n === "strip.png" || n === "strip.jpg")
          ),
          live_video_url: normalizeUrlOrFallback(
            manifest?.files?.liveVideo,
            findUrlByName((n) => n === "live.mp4" || n === "live.webm")
          ),
          live_reel_url: normalizeUrlOrFallback(
            manifest?.files?.liveReel,
            findUrlByName(
              (n) => n === "live-reel.mp4" || n === "live-reel.webm"
            )
          ),
          loop_gif_url: normalizeUrlOrFallback(
            manifest?.files?.loopGif,
            findUrlByName((n) => n === "loop.gif")
          ),
          photo_urls: photoUrls,
          r2_keys: objects.map((o) => o.key).slice(0, 24),
          total_size_bytes: totalSizeBytes,
          expires_at: new Date(expiresMs).toISOString(),
          created_at: new Date(createdMs).toISOString(),
        };
      })
    );

    if (rowsToUpsert.length > 0) {
      const { error: upsertError } = await admin
        .from("shared_outputs")
        .upsert(rowsToUpsert, { onConflict: "tenant_id,session_id" });

      if (upsertError) {
        return NextResponse.json(
          { error: upsertError.message },
          { status: 500 }
        );
      }
    }

    const { data: outputs, error: listError } = await admin
      .from("shared_outputs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<SharedOutput[]>();

    if (listError) {
      return NextResponse.json({ error: listError.message }, { status: 500 });
    }

    return NextResponse.json({
      syncedCount: rowsToUpsert.length,
      totalR2Sessions: sessionIds.length,
      outputs: outputs ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyinkronkan output dari Cloudflare R2",
      },
      { status: 500 }
    );
  }
}
