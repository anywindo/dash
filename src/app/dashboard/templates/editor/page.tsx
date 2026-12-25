import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeEditorTemplate, type EditorTemplate } from "@/lib/editor/editorStore";
import { EditorClientLoader } from "@/components/editor/EditorClientLoader";
import type { CloudTemplate, KioskDevice, TenantTemplate } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function TemplateEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; id?: string; new?: string }>;
}) {
  const ctx = await getDashboardContext();
  if (!ctx) {
    redirect("/login");
  }

  const params = await searchParams;
  const scope: "local" | "cloud" = params.scope === "cloud" ? "cloud" : "local";
  const templateId = params.id?.trim() || "";
  const isNew = params.new === "1" || !templateId;

  const admin = createSupabaseAdminClient();

  let initialTemplate: EditorTemplate | null = null;
  if (templateId) {
    if (scope === "local") {
      const { data } = await admin
        .from("tenant_templates")
        .select("*")
        .eq("id", templateId)
        .eq("tenant_id", ctx.tenant.id)
        .maybeSingle<TenantTemplate>();

      if (data) {
        initialTemplate = normalizeEditorTemplate(
          data as unknown as Record<string, unknown>
        );
      }
    } else {
      const { data } = await admin
        .from("templates")
        .select("*")
        .eq("id", templateId)
        .eq("owner_id", ctx.user.id)
        .maybeSingle<CloudTemplate>();

      if (data) {
        initialTemplate = normalizeEditorTemplate(
          data as unknown as Record<string, unknown>
        );
      }
    }
  }

  const { data: devices } = await admin
    .from("kiosk_devices")
    .select("id, device_name, device_id")
    .eq("tenant_id", ctx.tenant.id)
    .order("device_name", { ascending: true });

  return (
    <EditorClientLoader
      scope={scope}
      initialTemplate={initialTemplate}
      openWizardInitially={isNew && !initialTemplate}
      devices={(devices ?? []) as Pick<KioskDevice, "id" | "device_name" | "device_id">[]}
    />
  );
}
