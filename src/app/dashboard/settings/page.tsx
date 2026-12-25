import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { MerchantSettingsForm } from "@/components/dashboard/settings-forms";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsMerchantPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Merchant & Harga"
        subtitle="Atur nama merchant, harga sesi standar, harga cetak ulang, dan batas waktu pembayaran QRIS."
      />

      <MerchantSettingsForm
        key={`merchant-${ctx.tenant.id}`}
        initialTenant={ctx.tenant}
      />
    </HigSettingsPane>
  );
}
