import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { queueTemplateSyncForTenantDevices } from "@/lib/templateSync";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      deviceIds?: unknown;
    };

    const requestedIds = Array.isArray(body.deviceIds)
      ? body.deviceIds.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0
        )
      : [];

    const admin = createSupabaseAdminClient();
    const result = await queueTemplateSyncForTenantDevices(admin, {
      tenantId: ctx.tenant.id,
      createdBy: ctx.user.id,
      deviceIds: requestedIds.length > 0 ? requestedIds : undefined,
    });

    if (result.targetDevicesCount === 0) {
      return NextResponse.json(
        { error: "Tidak ada perangkat kiosk yang dipilih atau terdaftar." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      syncedDevices: result.syncedDevices,
      commands: result.commands,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}