import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  DeviceCommand,
  DeviceUsageLog,
  KioskDevice,
} from "@/types/database";
import { LogsManager } from "@/components/dashboard/logs-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function LogsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const [devicesRes, commandsRes, usageLogsRes] = await Promise.all([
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
      .limit(100)
      .returns<DeviceCommand[]>(),
    admin
      .from("device_usage_logs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<DeviceUsageLog[]>(),
  ]);

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Log & Aktivitas"
        subtitle="Pantau penggunaan mesin kiosk, telemetri berkala, dan riwayat perintah jarak jauh."
      />

      <LogsManager
        key={ctx.tenant.id}
        tenantId={ctx.tenant.id}
        initialDevices={devicesRes.data ?? []}
        initialCommands={commandsRes.data ?? []}
        initialUsageLogs={usageLogsRes.data ?? []}
      />
    </HigSettingsPane>
  );
}
