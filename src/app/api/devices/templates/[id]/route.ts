import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { deleteFrameFromCloudinary } from "@/lib/cloudinary";
import { isValidUuid } from "@/lib/templates";
import { queueTemplateSyncForTenantDevices } from "@/lib/templateSync";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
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

    if (!isValidUuid(id)) {
      return NextResponse.json({ ok: true, id, deleted: false });
    }

    const { data: existing, error: fetchError } = await auth.admin
      .from("tenant_templates")
      .select("id, frame_image_url")
      .eq("id", id)
      .eq("tenant_id", auth.tenant.id)
      .maybeSingle<{ id: string; frame_image_url: string | null }>();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }

    if (!existing) {
      return NextResponse.json({ ok: true, id, deleted: false });
    }

    const { error: deleteError } = await auth.admin
      .from("tenant_templates")
      .delete()
      .eq("id", id)
      .eq("tenant_id", auth.tenant.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    if (existing.frame_image_url) {
      void deleteFrameFromCloudinary(existing.frame_image_url);
    }

    try {
      await queueTemplateSyncForTenantDevices(auth.admin, {
        tenantId: auth.tenant.id,
        createdBy: auth.user.id,
        excludeDeviceId: auth.device.id,
      });
    } catch {
      // Non-fatal
    }

    return NextResponse.json({ ok: true, id, deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}