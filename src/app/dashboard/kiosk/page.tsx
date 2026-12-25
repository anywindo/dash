import { redirect } from "next/navigation";
import { Maximize2 } from "lucide-react";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice } from "@/types/database";
import { KioskOptionsManager } from "@/components/dashboard/kiosk-options-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function KioskModePage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const { data: devices } = await admin
    .from("kiosk_devices")
    .select("*")
    .eq("tenant_id", ctx.tenant.id)
    .order("created_at", { ascending: false })
    .returns<KioskDevice[]>();

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        icon={<Maximize2 className="h-5 w-5" />}
        title="Mode Kiosk"
        subtitle="Sinkronkan dan kelola opsi Mode Kiosk, sesi, syarat & ketentuan, serta pembatasan fitur pada perangkat kiosk."
      />

      <KioskOptionsManager
        key={ctx.tenant.id}
        tenantId={ctx.tenant.id}
        initialDevices={devices ?? []}
      />
    </HigSettingsPane>
  );
}
