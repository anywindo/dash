import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStaleCommandCutoffIso } from "@/lib/deviceSync";
import type { CommandType, DeviceCommand } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

const ALLOWED_COMMANDS = new Set<CommandType>([
  "grant_free_session",
  "force_logout",
]);

export async function POST(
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
      commandType?: CommandType;
    };

    if (!body.commandType || !ALLOWED_COMMANDS.has(body.commandType)) {
      return NextResponse.json(
        { error: "commandType tidak valid" },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: device } = await admin
      .from("kiosk_devices")
      .select("id")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle();

    if (!device) {
      return NextResponse.json(
        { error: "Perangkat tidak ditemukan" },
        { status: 404 }
      );
    }

    const staleCutoffIso = getStaleCommandCutoffIso();
    await admin
      .from("device_commands")
      .update({ status: "expired" })
      .eq("device_id", device.id)
      .eq("status", "pending")
      .lt("created_at", staleCutoffIso);

    const { data: existingPending } = await admin
      .from("device_commands")
      .select("id")
      .eq("device_id", device.id)
      .eq("command_type", body.commandType)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();

    if (existingPending) {
      return NextResponse.json(
        { error: "Perintah yang sama masih menunggu konfirmasi dari kiosk" },
        { status: 409 }
      );
    }

    const { data: command, error } = await admin
      .from("device_commands")
      .insert({
        device_id: device.id,
        tenant_id: ctx.tenant.id,
        command_type: body.commandType,
        status: "pending",
        created_by: ctx.user.id,
      })
      .select("*")
      .single<DeviceCommand>();

    if (error || !command) {
      return NextResponse.json(
        { error: error?.message || "Gagal mengirim perintah" },
        { status: 500 }
      );
    }

    return NextResponse.json({ command }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
