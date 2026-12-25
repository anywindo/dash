import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice, SharedOutput } from "@/types/database";
import { SharedOutputsManager } from "@/components/dashboard/shared-outputs-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function OutputsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const [outputsRes, devicesRes] = await Promise.all([
    admin
      .from("shared_outputs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<SharedOutput[]>(),
    admin
      .from("kiosk_devices")
      .select("id, device_name")
      .eq("tenant_id", ctx.tenant.id)
      .order("device_name", { ascending: true })
      .returns<Pick<KioskDevice, "id" | "device_name">[]>(),
  ]);

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Output Foto"
        subtitle="Pantau, pratinjau, dan hapus hasil foto bersama dari mesin kiosk di Cloudflare R2."
      />

      <SharedOutputsManager
        key={ctx.tenant.id}
        tenantId={ctx.tenant.id}
        initialOutputs={outputsRes.data ?? []}
        devices={devicesRes.data ?? []}
        initialError={outputsRes.error?.message ?? null}
      />
    </HigSettingsPane>
  );
}
