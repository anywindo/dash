import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeviceCommand, KioskDevice } from "@/types/database";
import { DevicesManager } from "@/components/dashboard/devices-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const [devicesRes, commandsRes] = await Promise.all([
    admin
      .from("kiosk_devices")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .returns<KioskDevice[]>(),
    admin
      .from("device_commands")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<DeviceCommand[]>(),
  ]);

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Perangkat Kiosk"
        subtitle="Monitor status mesin, maintenance jarak jauh, sesi gratis darurat, dan pindah kepemilikan."
      />

      <DevicesManager
        tenantId={ctx.tenant.id}
        initialDevices={devicesRes.data ?? []}
        initialCommands={commandsRes.data ?? []}
      />
    </HigSettingsPane>
  );
}
