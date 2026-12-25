import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStaleCommandCutoffIso } from "@/lib/deviceSync";
import {
  buildKioskSyncTemplatesPayload,
  selectTemplatesForDevice,
} from "@/lib/templates";
import type { DeviceCommand, KioskDevice, TenantTemplate } from "@/types/database";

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
      ? body.deviceIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    const admin = createSupabaseAdminClient();

    let devicesQuery = admin
      .from("kiosk_devices")
      .select("id, device_name")
      .eq("tenant_id", ctx.tenant.id);

    if (requestedIds.length > 0) {
      devicesQuery = devicesQuery.in("id", requestedIds);
    }

    const [{ data: devices, error: devError }, { data: templates, error: tplError }] =
      await Promise.all([
        devicesQuery,
        admin
          .from("tenant_templates")
          .select("*")
          .eq("tenant_id", ctx.tenant.id)
          .order("updated_at", { ascending: false }),
      ]);

    if (devError) {
      return NextResponse.json({ error: devError.message }, { status: 500 });
    }
    if (tplError) {
      return NextResponse.json({ error: tplError.message }, { status: 500 });
    }

    const targetDevices = (devices ?? []) as Pick<KioskDevice, "id" | "device_name">[];
    if (targetDevices.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada perangkat kiosk yang dipilih atau terdaftar." },
        { status: 400 }
      );
    }

    const allTemplates = (templates ?? []) as TenantTemplate[];
    const staleCutoffIso = getStaleCommandCutoffIso();
    const syncedAt = new Date().toISOString();
    const commands: DeviceCommand[] = [];

    for (const device of targetDevices) {
      const deviceTemplates = selectTemplatesForDevice(allTemplates, device.id);
      const payloadTemplates = buildKioskSyncTemplatesPayload(deviceTemplates);

      await admin
        .from("device_commands")
        .update({ status: "expired" })
        .eq("device_id", device.id)
        .eq("status", "pending")
        .or(`command_type.eq.sync_local_templates,created_at.lt.${staleCutoffIso}`);

      const { data: command, error: cmdErr } = await admin
        .from("device_commands")
        .insert({
          device_id: device.id,
          tenant_id: ctx.tenant.id,
          command_type: "sync_local_templates",
          status: "pending",
          payload: {
            templates: payloadTemplates,
            replaceManaged: true,
            syncedAt,
          },
          created_by: ctx.user.id,
        })
        .select("*")
        .single<DeviceCommand>();

      if (cmdErr || !command) {
        return NextResponse.json(
          {
            error:
              cmdErr?.message ||
              `Gagal mengirim sinkronisasi ke ${device.device_name}.`,
          },
          { status: 500 }
        );
      }

      commands.push(command);
    }

    return NextResponse.json({
      syncedDevices: commands.length,
      commands,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
