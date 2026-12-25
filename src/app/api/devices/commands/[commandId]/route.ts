import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeviceCommand } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ commandId: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { commandId } = await context.params;
    const admin = createSupabaseAdminClient();

    const { data: command, error } = await admin
      .from("device_commands")
      .update({ status: "expired" })
      .eq("id", commandId)
      .eq("tenant_id", ctx.tenant.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle<DeviceCommand>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!command) {
      const { data: existing, error: fetchErr } = await admin
        .from("device_commands")
        .select("*")
        .eq("id", commandId)
        .eq("tenant_id", ctx.tenant.id)
        .maybeSingle<DeviceCommand>();

      if (fetchErr) {
        return NextResponse.json({ error: fetchErr.message }, { status: 500 });
      }
      if (existing) {
        return NextResponse.json({ command: existing, alreadyResolved: true });
      }

      return NextResponse.json(
        { error: "Perintah tidak ditemukan atau sudah diproses" },
        { status: 404 }
      );
    }

    return NextResponse.json({ command });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal membatalkan perintah",
      },
      { status: 500 }
    );
  }
}
