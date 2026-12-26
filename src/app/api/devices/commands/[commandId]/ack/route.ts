import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(
  request: Request,
  context: { params: Promise<{ commandId: string }> }
) {
  try {
    const { commandId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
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

    const { data: command, error } = await auth.admin
      .from("device_commands")
      .update({
        status: "acknowledged",
        acknowledged_at: new Date().toISOString(),
      })
      .eq("id", commandId)
      .eq("device_id", auth.device.id)
      .eq("tenant_id", auth.tenant.id)
      .eq("status", "pending")
      .select("id, status, acknowledged_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!command) {
      const { data: existing, error: fetchErr } = await auth.admin
        .from("device_commands")
        .select("id, status, acknowledged_at")
        .eq("id", commandId)
        .eq("device_id", auth.device.id)
        .eq("tenant_id", auth.tenant.id)
        .maybeSingle();

      if (fetchErr) {
        return NextResponse.json({ error: fetchErr.message }, { status: 500 });
      }
      if (!existing) {
        return NextResponse.json(
          { error: "Command tidak ditemukan" },
          { status: 404 }
        );
      }
      if (existing.status === "acknowledged") {
        return NextResponse.json({ command: existing, alreadyAcknowledged: true });
      }
      return NextResponse.json(
        {
          error: "Command sudah tidak aktif",
          command: existing,
          code: "COMMAND_NOT_PENDING",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ command });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
