"use client";

import dynamic from "next/dynamic";
import type { EditorTemplate } from "@/lib/editor/editorStore";
import type { KioskDevice } from "@/types/database";

const TemplateEditorWorkspace = dynamic(
  () => import("@/components/editor/TemplateEditorWorkspace"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[calc(100vh-60px)] items-center justify-center bg-background text-sm text-muted-foreground">
        Memuat Template Editor...
      </div>
    ),
  }
);

export function EditorClientLoader({
  scope,
  initialTemplate,
  openWizardInitially,
  devices,
}: {
  scope: "local" | "cloud";
  initialTemplate: EditorTemplate | null;
  openWizardInitially?: boolean;
  devices: Pick<KioskDevice, "id" | "device_name" | "device_id">[];
}) {
  return (
    <TemplateEditorWorkspace
      scope={scope}
      initialTemplate={initialTemplate}
      openWizardInitially={openWizardInitially}
      devices={devices}
    />
  );
}
