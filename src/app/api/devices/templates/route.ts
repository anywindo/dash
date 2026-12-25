import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import {
  buildKioskSyncTemplatesPayload,
  selectTemplatesForDevice,
} from "@/lib/templates";
import type { TenantTemplate } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const deviceId = url.searchParams.get("deviceId");
    const tenantId = url.searchParams.get("tenantId");

    const auth = await authenticateKioskDevice(request, deviceId, tenantId);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const { data, error } = await auth.admin
      .from("tenant_templates")
      .select("*")
      .eq("tenant_id", auth.tenant.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const templates = selectTemplatesForDevice(
      (data ?? []) as TenantTemplate[],
      auth.device.id
    );

    return NextResponse.json({
      templates: buildKioskSyncTemplatesPayload(templates),
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
