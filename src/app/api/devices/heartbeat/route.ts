import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import {
  getStaleCommandCutoffIso,
  resolveHeartbeatPaperCapacity,
  resolveHeartbeatPrintCount,
  wasEditedSinceLastHeartbeat,
} from "@/lib/deviceSync";
import type { DeviceCommand } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
      cameraStatus?: string;
      printerStatus?: string;
      printCount?: number;
      paperCapacity?: number;
    };

    const auth = await authenticateKioskDevice(
      request,
      body.deviceId,
      body.tenantId
    );
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const editedSinceLastHeartbeat = wasEditedSinceLastHeartbeat(
      auth.device.last_seen_at,
      auth.device.updated_at
    );

    const updates: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
    };

    if (typeof body.cameraStatus === "string" && body.cameraStatus.trim()) {
      updates.camera_status = body.cameraStatus.trim().slice(0, 40);
    }
    if (typeof body.printerStatus === "string" && body.printerStatus.trim()) {
      updates.printer_status = body.printerStatus.trim().slice(0, 40);
    }

    const nextPrintCount = resolveHeartbeatPrintCount({
      currentPrintCount: auth.device.print_count,
      incomingPrintCount: body.printCount,
      editedSinceLastHeartbeat,
    });
    if (nextPrintCount !== undefined) {
      updates.print_count = nextPrintCount;
    }

    const nextPaperCapacity = resolveHeartbeatPaperCapacity({
      currentPaperCapacity: auth.device.paper_capacity,
      incomingPaperCapacity: body.paperCapacity,
      editedSinceLastHeartbeat,
    });
    if (nextPaperCapacity !== undefined) {
      updates.paper_capacity = nextPaperCapacity;
    }

    const effectivePrintCount = nextPrintCount ?? auth.device.print_count;
    const effectivePaperCapacity =
      nextPaperCapacity ?? auth.device.paper_capacity;

    const { error: updateErr } = await auth.admin
      .from("kiosk_devices")
      .update(updates)
      .eq("id", auth.device.id);

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message },
        { status: 500 }
      );
    }

    const staleCutoffIso = getStaleCommandCutoffIso();
    await auth.admin
      .from("device_commands")
      .update({ status: "expired" })
      .eq("device_id", auth.device.id)
      .eq("status", "pending")
      .lt("created_at", staleCutoffIso);

    const { data: pendingCommands } = await auth.admin
      .from("device_commands")
      .select("id, command_type, status, created_at")
      .eq("device_id", auth.device.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .returns<Pick<DeviceCommand, "id" | "command_type" | "status" | "created_at">[]>();

    return NextResponse.json({
      kioskUuid: auth.device.id,
      deviceId: auth.device.device_id,
      licenseStatus: auth.device.license_status,
      licenseExpiresAt: auth.device.license_expires_at,
      maintenanceMode: auth.device.maintenance_mode,
      maintenanceMessage: auth.device.maintenance_message,
      defaultPriceIdr: auth.tenant.default_price_idr,
      reprintPriceIdr: auth.tenant.reprint_price_idr ?? null,
      merchantName: auth.tenant.merchant_name,
      printCount: effectivePrintCount,
      paperCapacity: effectivePaperCapacity,
      pendingCommands: pendingCommands ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
