import type { User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice, Tenant, TenantRole } from "@/types/database";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

export interface KioskMembership {
  role: TenantRole;
  tenant: Tenant;
}

export type KioskUserAuthResult =
  | {
      ok: true;
      user: User;
      tenant: Tenant;
      role: TenantRole;
      memberships: KioskMembership[];
      admin: AdminClient;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code?: string;
    };

export type KioskDeviceAuthResult =
  | {
      ok: true;
      user: User;
      tenant: Tenant;
      role: TenantRole;
      memberships: KioskMembership[];
      device: KioskDevice;
      admin: AdminClient;
    }
  | {
      ok: false;
      status: number;
      error: string;
      code?: string;
    };

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function authenticateKioskUser(
  req: Request,
  requestedTenantId?: string | null
): Promise<KioskUserAuthResult> {
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Missing Bearer authorization token",
      code: "MISSING_TOKEN",
    };
  }

  const admin = createSupabaseAdminClient();
  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);

  if (authError || !user) {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired Supabase JWT",
      code: "INVALID_TOKEN",
    };
  }

  const { data: memberships, error: memberError } = await admin
    .from("tenant_members")
    .select("role, created_at, tenant:tenants(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (memberError) {
    return {
      ok: false,
      status: 500,
      error: "Failed to verify tenant membership",
    };
  }

  const rows = (memberships ?? []) as unknown as Array<{
    role: TenantRole;
    tenant: Tenant | null;
  }>;

  // Deterministic default when the kiosk doesn't name a tenant: owned tenants first, then oldest membership
  const validRows: KioskMembership[] = rows
    .filter((r): r is KioskMembership => Boolean(r.tenant))
    .map((r) => ({ role: r.role, tenant: r.tenant }))
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));

  if (validRows.length === 0) {
    return {
      ok: false,
      status: 403,
      error: "Account is not a member of any tenant",
      code: "NO_TENANT",
    };
  }

  const targetTenantId =
    requestedTenantId?.trim() || req.headers.get("x-tenant-id")?.trim() || null;

  const matched = targetTenantId
    ? validRows.find((r) => r.tenant.id === targetTenantId)
    : validRows[0];

  if (!matched) {
    return {
      ok: false,
      status: 403,
      error: "Account does not belong to the requested tenant",
      code: "TENANT_FORBIDDEN",
    };
  }

  return {
    ok: true,
    user,
    tenant: matched.tenant,
    role: matched.role,
    memberships: validRows,
    admin,
  };
}

export function hasExplicitTenant(
  req: Request,
  requestedTenantId?: string | null
): boolean {
  return Boolean(
    requestedTenantId?.trim() || req.headers.get("x-tenant-id")?.trim()
  );
}

export async function authenticateKioskDevice(
  req: Request,
  deviceId: string | undefined | null,
  requestedTenantId?: string | null
): Promise<KioskDeviceAuthResult> {
  const cleanDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";
  if (!cleanDeviceId) {
    return {
      ok: false,
      status: 400,
      error: "deviceId is required",
      code: "MISSING_DEVICE_ID",
    };
  }

  const userAuth = await authenticateKioskUser(req, requestedTenantId);
  if (!userAuth.ok) {
    return userAuth;
  }

  const { data: device, error: deviceError } = await userAuth.admin
    .from("kiosk_devices")
    .select("*")
    .eq("device_id", cleanDeviceId)
    .maybeSingle<KioskDevice>();

  if (deviceError) {
    return {
      ok: false,
      status: 500,
      error: "Failed to lookup kiosk device",
    };
  }

  if (!device) {
    return {
      ok: false,
      status: 404,
      error: "Kiosk device is not registered",
      code: "DEVICE_NOT_REGISTERED",
    };
  }

  let auth = userAuth;
  if (device.tenant_id !== auth.tenant.id && !hasExplicitTenant(req, requestedTenantId)) {
    const deviceMembership = auth.memberships.find(
      (m) => m.tenant.id === device.tenant_id
    );
    if (deviceMembership) {
      auth = { ...auth, tenant: deviceMembership.tenant, role: deviceMembership.role };
    }
  }

  if (device.tenant_id !== auth.tenant.id) {
    return {
      ok: false,
      status: 403,
      error: "Kiosk device belongs to a different tenant",
      code: "DEVICE_TENANT_MISMATCH",
    };
  }

  if (
    device.license_status === "active" &&
    device.license_expires_at &&
    new Date(device.license_expires_at).getTime() <= Date.now()
  ) {
    await auth.admin
      .from("kiosk_devices")
      .update({ license_status: "expired" })
      .eq("id", device.id);
    device.license_status = "expired";
  }

  return {
    ...auth,
    device,
  };
}
