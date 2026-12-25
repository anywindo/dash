import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import { TemplatesManager } from "@/components/dashboard/templates-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";
import type { CloudTemplate, KioskDevice, TenantTemplate } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function DashboardTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await getDashboardContext();
  if (!ctx) {
    redirect("/login");
  }

  const params = await searchParams;
  const initialTab = params.tab === "cloud" ? "cloud" : "local";

  const admin = createSupabaseAdminClient();

  const [
    { data: localTemplates },
    { data: cloudTemplates },
    { data: devices },
  ] = await Promise.all([
    admin
      .from("tenant_templates")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("updated_at", { ascending: false }),
    admin
      .from("templates")
      .select("*")
      .eq("owner_id", ctx.user.id)
      .order("updated_at", { ascending: false }),
    admin
      .from("kiosk_devices")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("device_name", { ascending: true }),
  ]);

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Template & Editor"
        subtitle="Desain bingkai photobooth, kelola template privat kiosk, dan kelola template cloud akun Anda."
      />

      <TemplatesManager
        initialTab={initialTab}
        initialLocalTemplates={(localTemplates ?? []) as TenantTemplate[]}
        initialCloudTemplates={(cloudTemplates ?? []) as CloudTemplate[]}
        devices={(devices ?? []) as KioskDevice[]}
        cloudinaryConfigured={isCloudinaryConfigured()}
      />
    </HigSettingsPane>
  );
}
