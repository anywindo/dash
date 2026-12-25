import { NextResponse } from "next/server";
import { getDashboardContext, verifyAccountPassword } from "@/lib/dashboardAuth";
import { HHMM_REGEX } from "@/lib/deviceSchedule";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordDeviceUsageLogs, type UsageLogEntry } from "@/lib/usageLog";
import type { KioskDevice, OperationMode } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      deviceName?: string;
      maintenanceMode?: boolean;
      maintenanceMessage?: string | null;
      paperCapacity?: number;
      printCount?: number;
      operationMode?: OperationMode;
      priceOverrideIdr?: number | null;
      reprintPriceOverrideIdr?: number | null;
      operatingHoursEnabled?: boolean;
      openTime?: string | null;
      closeTime?: string | null;
    };

    const updates: Record<string, unknown> = {};

    if (typeof body.deviceName === "string" && body.deviceName.trim()) {
      updates.device_name = body.deviceName.trim().slice(0, 80);
    }
    if (typeof body.maintenanceMode === "boolean") {
      updates.maintenance_mode = body.maintenanceMode;
    }
    if (body.maintenanceMessage !== undefined) {
      updates.maintenance_message =
        typeof body.maintenanceMessage === "string" &&
        body.maintenanceMessage.trim()
          ? body.maintenanceMessage.trim().slice(0, 240)
          : null;
    }
    if (
      typeof body.paperCapacity === "number" &&
      Number.isInteger(body.paperCapacity) &&
      body.paperCapacity >= 0
    ) {
      updates.paper_capacity = body.paperCapacity;
    }
    if (
      typeof body.printCount === "number" &&
      Number.isInteger(body.printCount) &&
      body.printCount >= 0
    ) {
      updates.print_count = body.printCount;
    }
    if (body.operationMode !== undefined) {
      if (body.operationMode !== "paid" && body.operationMode !== "free_event") {
        return NextResponse.json(
          { error: "operationMode harus paid atau free_event" },
          { status: 400 }
        );
      }
      updates.operation_mode = body.operationMode;
    }
    if (body.priceOverrideIdr !== undefined) {
      if (body.priceOverrideIdr === null) {
        updates.price_override_idr = null;
      } else {
        const parsed = Number(body.priceOverrideIdr);
        if (!Number.isInteger(parsed) || parsed < 1000 || parsed > 100_000_000) {
          return NextResponse.json(
            { error: "Harga khusus per sesi minimal Rp 1.000 (bilangan bulat)" },
            { status: 400 }
          );
        }
        updates.price_override_idr = parsed;
      }
    }
    if (body.reprintPriceOverrideIdr !== undefined) {
      if (body.reprintPriceOverrideIdr === null) {
        updates.reprint_price_override_idr = null;
      } else {
        const parsed = Number(body.reprintPriceOverrideIdr);
        if (!Number.isInteger(parsed) || parsed < 1000 || parsed > 100_000_000) {
          return NextResponse.json(
            { error: "Harga cetak ulang khusus minimal Rp 1.000 (bilangan bulat)" },
            { status: 400 }
          );
        }
        updates.reprint_price_override_idr = parsed;
      }
    }
    if (typeof body.operatingHoursEnabled === "boolean") {
      updates.operating_hours_enabled = body.operatingHoursEnabled;
    }
    if (body.openTime !== undefined) {
      if (body.openTime === null || body.openTime === "") {
        updates.open_time = null;
      } else if (typeof body.openTime === "string" && HHMM_REGEX.test(body.openTime.trim())) {
        updates.open_time = body.openTime.trim();
      } else {
        return NextResponse.json(
          { error: "Format jam buka harus HH:MM (00:00–23:59)" },
          { status: 400 }
        );
      }
    }
    if (body.closeTime !== undefined) {
      if (body.closeTime === null || body.closeTime === "") {
        updates.close_time = null;
      } else if (typeof body.closeTime === "string" && HHMM_REGEX.test(body.closeTime.trim())) {
        updates.close_time = body.closeTime.trim();
      } else {
        return NextResponse.json(
          { error: "Format jam tutup harus HH:MM (00:00–23:59)" },
          { status: 400 }
        );
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada field operasional yang diubah" },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: device, error } = await admin
      .from("kiosk_devices")
      .update(updates)
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .select("*")
      .maybeSingle<KioskDevice>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!device) {
      return NextResponse.json(
        { error: "Perangkat tidak ditemukan" },
        { status: 404 }
      );
    }

    const logEntries: UsageLogEntry[] = [];
    if (body.operationMode !== undefined) {
      logEntries.push({
        tenantId: ctx.tenant.id,
        deviceId: device.id,
        eventType: "mode_change",
        summary:
          device.operation_mode === "free_event"
            ? `${device.device_name} masuk Mode Event (Gratis)`
            : `${device.device_name} kembali ke Mode Berbayar (QRIS)`,
        metadata: { operationMode: device.operation_mode },
      });
    }
    if (typeof body.maintenanceMode === "boolean") {
      logEntries.push({
        tenantId: ctx.tenant.id,
        deviceId: device.id,
        eventType: "mode_change",
        summary: device.maintenance_mode
          ? `${device.device_name} masuk Mode Maintenance`
          : `${device.device_name} keluar dari Mode Maintenance`,
        metadata: { maintenanceMode: device.maintenance_mode },
      });
    }
    if (
      typeof body.paperCapacity === "number" ||
      typeof body.printCount === "number"
    ) {
      logEntries.push({
        tenantId: ctx.tenant.id,
        deviceId: device.id,
        eventType: "print",
        summary: `Counter kertas diperbarui (${device.print_count}/${device.paper_capacity} lbr)`,
        metadata: {
          printCount: device.print_count,
          paperCapacity: device.paper_capacity,
          paperRemaining:
            device.paper_capacity > 0
              ? Math.max(0, device.paper_capacity - device.print_count)
              : null,
        },
      });
    }
    if (logEntries.length > 0) {
      await recordDeviceUsageLogs(logEntries);
    }

    return NextResponse.json({ device });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      password?: string;
    };
    const verified = await verifyAccountPassword(ctx.user.email, body.password);
    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error },
        { status: verified.status }
      );
    }

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    const { data: deleted, error } = await admin
      .from("kiosk_devices")
      .delete()
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .select("id")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!deleted) {
      return NextResponse.json(
        { error: "Perangkat tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ unbound: true, id: deleted.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
