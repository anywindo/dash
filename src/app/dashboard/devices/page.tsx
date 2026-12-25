import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice } from "@/types/database";
import { DevicesManager } from "@/components/dashboard/devices-manager";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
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
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-[-0.03em]">Perangkat Kiosk</h1>
        <p className="text-sm text-muted-foreground">
          Monitor status mesin, maintenance jarak jauh, sesi gratis darurat,
          dan pindah kepemilikan.
        </p>
      </div>

      <DevicesManager tenantId={ctx.tenant.id} initialDevices={devices ?? []} />
    </div>
  );
}
