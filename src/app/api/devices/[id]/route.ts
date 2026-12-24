import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice } from "@/types/database";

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

    return NextResponse.json({ device });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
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
