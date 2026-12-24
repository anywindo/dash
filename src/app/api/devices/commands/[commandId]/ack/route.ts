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
      .select("id, status, acknowledged_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!command) {
      return NextResponse.json(
        { error: "Command tidak ditemukan" },
        { status: 404 }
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
