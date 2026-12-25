import { NextResponse } from "next/server";
import { authenticateKioskUser, hasExplicitTenant } from "@/lib/apiAuth";
import type { KioskDevice } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      deviceName?: string;
      paperCapacity?: number;
      tenantId?: string;
    };

    const deviceId =
      typeof body.deviceId === "string" ? body.deviceId.trim() : "";
    if (!deviceId || deviceId.length < 3 || deviceId.length > 128) {
      return NextResponse.json(
        { error: "deviceId wajib diisi (3-128 karakter)" },
        { status: 400 }
      );
    }

    const userAuth = await authenticateKioskUser(request, body.tenantId);
    if (!userAuth.ok) {
      return NextResponse.json(
        { error: userAuth.error, code: userAuth.code },
        { status: userAuth.status }
      );
    }

    const { data: existing } = await userAuth.admin
      .from("kiosk_devices")
      .select("*")
      .eq("device_id", deviceId)
      .maybeSingle<KioskDevice>();

    let auth = userAuth;
    if (
      existing &&
      existing.tenant_id !== auth.tenant.id &&
      !hasExplicitTenant(request, body.tenantId)
    ) {
      const deviceMembership = auth.memberships.find(
        (m) => m.tenant.id === existing.tenant_id
      );
      if (deviceMembership) {
        auth = { ...auth, tenant: deviceMembership.tenant, role: deviceMembership.role };
      }
    }

    if (existing && existing.tenant_id !== auth.tenant.id) {
      return NextResponse.json(
        {
          error:
            "Perangkat masih terikat ke penyewa lain. Lepas perangkat (unbind) di dashboard pemilik sebelumnya terlebih dahulu.",
          code: "DEVICE_BOUND_TO_OTHER_TENANT",
        },
        { status: 409 }
      );
    }

    const deviceName =
      typeof body.deviceName === "string" && body.deviceName.trim()
        ? body.deviceName.trim().slice(0, 80)
        : existing?.device_name || "iBooth Kiosk";

    const paperCapacity =
      typeof body.paperCapacity === "number" &&
      Number.isInteger(body.paperCapacity) &&
      body.paperCapacity >= 0
        ? body.paperCapacity
        : existing?.paper_capacity ?? 0;

    const nowIso = new Date().toISOString();

    if (existing) {
      const { data: updated, error } = await auth.admin
        .from("kiosk_devices")
        .update({
          device_name: deviceName,
          paper_capacity: paperCapacity,
          last_seen_at: nowIso,
        })
        .eq("id", existing.id)
        .select("*")
        .single<KioskDevice>();

      if (error || !updated) {
        return NextResponse.json(
          { error: error?.message || "Gagal memperbarui perangkat" },
          { status: 500 }
        );
      }

      // Expire any stale pending force_logout commands on fresh device registration
      await auth.admin
        .from("device_commands")
        .update({ status: "expired" })
        .eq("device_id", existing.id)
        .eq("command_type", "force_logout")
        .eq("status", "pending");

      return NextResponse.json({ device: updated, tenant: auth.tenant });
    }

    const { data: created, error: insertError } = await auth.admin
      .from("kiosk_devices")
      .insert({
        tenant_id: auth.tenant.id,
        device_id: deviceId,
        device_name: deviceName,
        license_status: "active",
        paper_capacity: paperCapacity,
        last_seen_at: nowIso,
      })
      .select("*")
      .single<KioskDevice>();

    if (insertError || !created) {
      return NextResponse.json(
        { error: insertError?.message || "Gagal mendaftarkan perangkat" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { device: created, tenant: auth.tenant },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
