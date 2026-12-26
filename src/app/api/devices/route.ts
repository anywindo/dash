import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeviceCommand, KioskDevice } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const deviceId = url.searchParams.get("id")?.trim() || null;

    const admin = createSupabaseAdminClient();
    let devicesQuery = admin
      .from("kiosk_devices")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false });

    if (deviceId) {
      devicesQuery = devicesQuery.eq("id", deviceId);
    }

    const commandsQuery = admin
      .from("device_commands")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(50);

    const [devicesRes, commandsRes] = await Promise.all([
      deviceId
        ? devicesQuery.maybeSingle<KioskDevice>()
        : devicesQuery.returns<KioskDevice[]>(),
      deviceId
        ? admin
            .from("device_commands")
            .select("*")
            .eq("tenant_id", ctx.tenant.id)
            .eq("device_id", deviceId)
            .order("created_at", { ascending: false })
            .limit(20)
            .returns<DeviceCommand[]>()
        : commandsQuery.returns<DeviceCommand[]>(),
    ]);

    if (devicesRes.error) {
      return NextResponse.json(
        { error: devicesRes.error.message },
        { status: 500 }
      );
    }
    if (commandsRes.error) {
      return NextResponse.json(
        { error: commandsRes.error.message },
        { status: 500 }
      );
    }

    if (deviceId) {
      const device = devicesRes.data as KioskDevice | null;
      if (!device) {
        return NextResponse.json(
          { error: "Perangkat tidak ditemukan" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        device,
        commands: (commandsRes.data ?? []) as DeviceCommand[],
      });
    }

    return NextResponse.json({
      devices: (devicesRes.data ?? []) as KioskDevice[],
      commands: (commandsRes.data ?? []) as DeviceCommand[],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
