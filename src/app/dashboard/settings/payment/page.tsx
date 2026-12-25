import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantPaymentConfig } from "@/types/database";
import { MidtransSettingsForm } from "@/components/dashboard/settings-forms";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentPage() {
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
        title="Pembayaran Midtrans"
        subtitle="Konfigurasi kredensial Midtrans BYOK (Core API) dan URL notifikasi webhook."
      />

      <MidtransSettingsForm
        key={`midtrans-${ctx.tenant.id}`}
        canManagePayment={ctx.role === "owner"}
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
