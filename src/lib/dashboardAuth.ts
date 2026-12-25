import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createClient, type User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Tenant, TenantRole } from "@/types/database";

export interface DashboardMembership {
  role: TenantRole;
  tenant: Tenant;
}

export interface DashboardContext {
  user: User;
  tenant: Tenant;
  role: TenantRole;
  memberships: DashboardMembership[];
}

export function slugifyTenant(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "ibooth"}-${suffix}`;
}

export async function provisionFirstTenantForUser(params: {
  userId: string;
  email?: string | null;
  businessName?: string | null;
}): Promise<DashboardMembership> {
  const admin = createSupabaseAdminClient();

  const { data: existing, error: existingErr } = await admin
    .from("tenant_members")
    .select("role, tenant:tenants(*)")
    .eq("user_id", params.userId);

  if (existingErr) {
    throw new Error(`Failed to check tenant membership: ${existingErr.message}`);
  }

  const firstExisting = ((existing ?? []) as unknown as Array<{
    role: TenantRole;
    tenant: Tenant | null;
  }>).find((r): r is DashboardMembership => Boolean(r.tenant));

  if (firstExisting) {
    return firstExisting;
  }

  const emailPrefix = params.email ? params.email.split("@")[0] : "";
  const cleanName =
    params.businessName?.trim() ||
    (emailPrefix ? `Studio ${emailPrefix}` : "Studio Photobooth");

  const { data: tenant, error: createTenantErr } = await admin
    .from("tenants")
    .insert({
      name: cleanName,
      slug: slugifyTenant(cleanName),
      merchant_name: cleanName,
      default_price_idr: 25000,
      qris_expiry_seconds: 300,
    })
    .select("*")
    .single<Tenant>();

  if (createTenantErr || !tenant) {
    throw new Error(
      `Failed to create default tenant: ${createTenantErr?.message || "unknown"}`
    );
  }

  const { error: memberErr } = await admin.from("tenant_members").insert({
    tenant_id: tenant.id,
    user_id: params.userId,
    role: "owner",
  });

  if (memberErr) {
    await admin.from("tenants").delete().eq("id", tenant.id);
    throw new Error(`Failed to link tenant owner: ${memberErr.message}`);
  }

  return { role: "owner", tenant };
}

export async function getDashboardContext(options?: {
  autoProvision?: boolean;
}): Promise<DashboardContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data: rows, error: memberError } = await admin
    .from("tenant_members")
    .select("role, tenant:tenants(*)")
    .eq("user_id", user.id);

  if (memberError) {
    throw new Error(`Failed to load dashboard tenant: ${memberError.message}`);
  }

  let memberships = ((rows ?? []) as unknown as Array<{
    role: TenantRole;
    tenant: Tenant | null;
  }>).filter((r): r is DashboardMembership => Boolean(r.tenant));

  if (memberships.length === 0) {
    if (!options?.autoProvision) {
      return null;
    }
    const created = await provisionFirstTenantForUser({
      userId: user.id,
      email: user.email,
      businessName:
        (user.user_metadata?.business_name as string | undefined) ||
        (user.user_metadata?.display_name as string | undefined) ||
        null,
    });
    memberships = [created];
  }

  const cookieStore = await cookies();
  const activeCookieTenantId = cookieStore.get("ibooth_tenant_id")?.value;
  const active =
    (activeCookieTenantId &&
      memberships.find((m) => m.tenant.id === activeCookieTenantId)) ||
    memberships[0];

  return {
    user,
    tenant: active.tenant,
    role: active.role,
    memberships,
  };
}

export async function verifyAccountPassword(
  email: string | undefined | null,
  password: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!email) {
    return {
      ok: false,
      status: 400,
      error: "Akun tidak memiliki email untuk verifikasi password.",
    };
  }
  if (typeof password !== "string" || password.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Masukkan password akun Anda untuk konfirmasi.",
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: "Konfigurasi autentikasi server belum lengkap.",
    };
  }

  const verifier = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { error } = await verifier.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return {
      ok: false,
      status: 403,
      error: "Password akun salah. Silakan coba lagi.",
    };
  }

  return { ok: true };
}
