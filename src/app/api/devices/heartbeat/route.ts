import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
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

    const updates: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
    };

    if (typeof body.cameraStatus === "string" && body.cameraStatus.trim()) {
      updates.camera_status = body.cameraStatus.trim().slice(0, 40);
    }
    if (typeof body.printerStatus === "string" && body.printerStatus.trim()) {
      updates.printer_status = body.printerStatus.trim().slice(0, 40);
    }
    if (
      typeof body.printCount === "number" &&
      Number.isInteger(body.printCount) &&
      body.printCount >= 0
    ) {
      updates.print_count = body.printCount;
    }
    if (
      typeof body.paperCapacity === "number" &&
      Number.isInteger(body.paperCapacity) &&
      body.paperCapacity >= 0
    ) {
      updates.paper_capacity = body.paperCapacity;
    }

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
      merchantName: auth.tenant.merchant_name,
      pendingCommands: pendingCommands ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
