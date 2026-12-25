import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantPaymentConfig } from "@/types/database";
import { SettingsForms } from "@/components/dashboard/settings-forms";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const { data: cfg } = await admin
    .from("tenant_payment_configs")
    .select("environment, merchant_id, server_key_hint, is_enabled")
    .eq("tenant_id", ctx.tenant.id)
    .maybeSingle<
      Pick<
        TenantPaymentConfig,
        "environment" | "merchant_id" | "server_key_hint" | "is_enabled"
      >
    >();

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Pengaturan"
        subtitle="Konfigurasi harga sesi, kredensial Midtrans BYOK, dan URL webhook."
      />

      <SettingsForms
        initialTenant={ctx.tenant}
        initialPaymentConfig={{
          environment: cfg?.environment ?? "sandbox",
          merchantId: cfg?.merchant_id ?? "",
          serverKeyHint: cfg?.server_key_hint ?? null,
          isEnabled: cfg?.is_enabled ?? false,
        }}
      />
    </HigSettingsPane>
  );
}
