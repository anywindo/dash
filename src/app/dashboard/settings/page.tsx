import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantMember, TenantPaymentConfig } from "@/types/database";
import { SettingsForms } from "@/components/dashboard/settings-forms";
import {
  TeamManager,
  type TeamMemberItem,
} from "@/components/dashboard/team-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const [cfgRes, memberRowsRes] = await Promise.all([
    admin
      .from("tenant_payment_configs")
      .select("environment, merchant_id, server_key_hint, is_enabled")
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<
        Pick<
          TenantPaymentConfig,
          "environment" | "merchant_id" | "server_key_hint" | "is_enabled"
        >
      >(),
    admin
      .from("tenant_members")
      .select("user_id, role, created_at")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: true })
      .returns<Pick<TenantMember, "user_id" | "role" | "created_at">[]>(),
  ]);

  const cfg = cfgRes.data;
  const initialMembers: TeamMemberItem[] = await Promise.all(
    (memberRowsRes.data ?? []).map(async (row) => {
      const { data } = await admin.auth.admin
        .getUserById(row.user_id)
        .catch(() => ({ data: { user: null } }));
      return {
        userId: row.user_id,
        email: data?.user?.email ?? row.user_id,
        role: row.role,
        createdAt: row.created_at,
      };
    })
  );

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Pengaturan"
        subtitle="Konfigurasi harga sesi, kredensial Midtrans BYOK, URL webhook, dan akses tim."
      />

      <div className="space-y-6">
        <SettingsForms
          initialTenant={ctx.tenant}
          initialPaymentConfig={{
            environment: cfg?.environment ?? "sandbox",
            merchantId: cfg?.merchant_id ?? "",
            serverKeyHint: cfg?.server_key_hint ?? null,
            isEnabled: cfg?.is_enabled ?? false,
          }}
        />

        <TeamManager
          initialMembers={initialMembers}
          currentUserId={ctx.user.id}
          currentRole={ctx.role}
        />
      </div>
    </HigSettingsPane>
  );
}
