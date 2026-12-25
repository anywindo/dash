import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { AlertSettingsForm } from "@/components/dashboard/settings-forms";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsAlertsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Notifikasi & Alert"
        subtitle="Kirim peringatan otomatis ke Telegram, Discord, atau webhook saat mesin bermasalah atau kertas menipis."
      />

      <AlertSettingsForm
        key={`alerts-${ctx.tenant.id}`}
        initialTenant={ctx.tenant}
      />
    </HigSettingsPane>
  );
}
