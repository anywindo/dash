import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import {
  deleteFrameFromCloudinary,
  uploadFrameToCloudinary,
} from "@/lib/cloudinary";
import {
  buildKioskSyncTemplatesPayload,
  isValidUuid,
  selectTemplatesForDevice,
  validateTemplatePayload,
} from "@/lib/templates";
import { queueTemplateSyncForTenantDevices } from "@/lib/templateSync";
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

export async function POST(request: Request) {
  try {
    const rawBody = (await request.json().catch(() => null)) as {
      deviceId?: unknown;
      tenantId?: unknown;
      template?: unknown;
      localId?: unknown;
      clientUpdatedAt?: unknown;
    } | null;

    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json(
        { error: "Payload tidak valid." },
        { status: 400 }
      );
    }

    const deviceId =
      typeof rawBody.deviceId === "string" ? rawBody.deviceId : null;
    const tenantId =
      typeof rawBody.tenantId === "string" ? rawBody.tenantId : null;

    const auth = await authenticateKioskDevice(request, deviceId, tenantId);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const rawTemplate =
      rawBody.template &&
      typeof rawBody.template === "object" &&
      !Array.isArray(rawBody.template)
        ? (rawBody.template as Record<string, unknown>)
        : null;

    if (!rawTemplate) {
      return NextResponse.json(
        { error: "Data template tidak ditemukan." },
        { status: 400 }
      );
    }

    const validated = validateTemplatePayload(rawTemplate);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const localId =
      typeof rawBody.localId === "string" && rawBody.localId.trim()
        ? rawBody.localId.trim()
        : typeof rawTemplate.id === "string" && rawTemplate.id.trim()
          ? rawTemplate.id.trim()
          : "";

    const rawIncomingId =
      typeof rawTemplate.tenantTemplateId === "string" &&
      rawTemplate.tenantTemplateId.trim()
        ? rawTemplate.tenantTemplateId.trim()
        : localId;

    let existingSameTenant: TenantTemplate | null = null;
    let canUseIncomingUuid = isValidUuid(rawIncomingId);

    if (canUseIncomingUuid) {
      const { data: existingRow, error: fetchError } = await auth.admin
        .from("tenant_templates")
        .select("*")
        .eq("id", rawIncomingId)
        .maybeSingle<TenantTemplate>();

      if (fetchError) {
        return NextResponse.json(
          { error: fetchError.message },
          { status: 500 }
        );
      }

      if (existingRow) {
        if (existingRow.tenant_id === auth.tenant.id) {
          existingSameTenant = existingRow;
        } else {
          // Belongs to another tenant — allocate a fresh UUID on insert
          canUseIncomingUuid = false;
        }
      }
    }

    if (existingSameTenant) {
      const clientUpdatedAtRaw =
        typeof rawBody.clientUpdatedAt === "string"
          ? rawBody.clientUpdatedAt
          : typeof rawTemplate.updated_at === "string"
            ? rawTemplate.updated_at
            : null;
      const clientMs = clientUpdatedAtRaw
        ? Date.parse(clientUpdatedAtRaw)
        : Number.NaN;
      const serverMs = Date.parse(existingSameTenant.updated_at);

      if (
        Number.isFinite(clientMs) &&
        Number.isFinite(serverMs) &&
        serverMs > clientMs
      ) {
        return NextResponse.json({
          template: existingSameTenant,
          localId: localId || rawIncomingId,
          action: "kept_server",
        });
      }

      let nextFrameUrl = validated.data.frame_image_url;
      if (nextFrameUrl && nextFrameUrl.startsWith("data:image/")) {
        nextFrameUrl = await uploadFrameToCloudinary(
          nextFrameUrl,
          `ibooth/tenant-templates/${auth.tenant.id}`
        );
      }

      const updatePayload = {
        ...validated.data,
        frame_image_url: nextFrameUrl,
        is_active:
          typeof rawTemplate.is_active === "boolean"
            ? rawTemplate.is_active
            : existingSameTenant.is_active,
        sync_mode:
          typeof rawTemplate.sync_mode === "string"
            ? validated.data.sync_mode
            : existingSameTenant.sync_mode,
        target_device_ids: Array.isArray(rawTemplate.target_device_ids)
          ? validated.data.target_device_ids
          : existingSameTenant.target_device_ids,
      };

      const { data: updated, error: updateError } = await auth.admin
        .from("tenant_templates")
        .update(updatePayload)
        .eq("id", existingSameTenant.id)
        .eq("tenant_id", auth.tenant.id)
        .select("*")
        .single<TenantTemplate>();

      if (updateError || !updated) {
        return NextResponse.json(
          { error: updateError?.message || "Gagal memperbarui template." },
          { status: 500 }
        );
      }

      if (
        existingSameTenant.frame_image_url &&
        existingSameTenant.frame_image_url !== nextFrameUrl
      ) {
        void deleteFrameFromCloudinary(existingSameTenant.frame_image_url);
      }

      try {
        await queueTemplateSyncForTenantDevices(auth.admin, {
          tenantId: auth.tenant.id,
          createdBy: auth.user.id,
          excludeDeviceId: auth.device.id,
        });
      } catch {
        // Non-fatal: other devices will still pull on next sync/heartbeat
      }

      return NextResponse.json({
        template: updated,
        localId: localId || updated.id,
        action: "updated",
      });
    }

    let frameImageUrl = validated.data.frame_image_url;
    if (frameImageUrl && frameImageUrl.startsWith("data:image/")) {
      frameImageUrl = await uploadFrameToCloudinary(
        frameImageUrl,
        `ibooth/tenant-templates/${auth.tenant.id}`
      );
    }

    const insertPayload: Record<string, unknown> = {
      ...validated.data,
      frame_image_url: frameImageUrl,
      tenant_id: auth.tenant.id,
      created_by: auth.user.id,
      is_active: true,
      sync_mode: "all",
      target_device_ids: [],
    };
    if (canUseIncomingUuid) {
      insertPayload.id = rawIncomingId;
    }

    const { data: created, error: insertError } = await auth.admin
      .from("tenant_templates")
      .insert(insertPayload)
      .select("*")
      .single<TenantTemplate>();

    if (insertError || !created) {
      return NextResponse.json(
        { error: insertError?.message || "Gagal menyimpan template." },
        { status: 500 }
      );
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

    return NextResponse.json(
      {
        template: created,
        localId: localId || created.id,
        action: "created",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
