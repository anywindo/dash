"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  FileText,
  Loader2,
  MonitorSmartphone,
  Save,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isDeviceOnline } from "@/lib/utils";
import type { DeviceKioskOptions, KioskDevice } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import {
  HigSettingsRow,
  HigSettingsSection,
  HigSwitch,
} from "@/components/ui/hig-settings";

type TermsDraft = Pick<
  DeviceKioskOptions,
  "termsEnabled" | "termsTitle" | "customTermsMarkdown"
>;

const DEFAULT_TERMS: TermsDraft = {
  termsEnabled: true,
  termsTitle: "Terms & Privacy",
  customTermsMarkdown: "",
};

function mergeTerms(device?: KioskDevice | null): TermsDraft {
  const options = device?.hardware_config?.kioskOptions;
  return {
    termsEnabled:
      typeof options?.termsEnabled === "boolean"
        ? options.termsEnabled
        : DEFAULT_TERMS.termsEnabled,
    termsTitle:
      typeof options?.termsTitle === "string" && options.termsTitle.trim()
        ? options.termsTitle
        : DEFAULT_TERMS.termsTitle,
    customTermsMarkdown:
      typeof options?.customTermsMarkdown === "string"
        ? options.customTermsMarkdown
        : DEFAULT_TERMS.customTermsMarkdown,
  };
}

function sameTerms(left: TermsDraft, right: TermsDraft): boolean {
  return (
    left.termsEnabled === right.termsEnabled &&
    left.termsTitle === right.termsTitle &&
    left.customTermsMarkdown === right.customTermsMarkdown
  );
}

export function KioskTermsManager({
  tenantId,
  initialDevices,
}: {
  tenantId: string;
  initialDevices: KioskDevice[];
}) {
  const [devices, setDevices] = useState<KioskDevice[]>(initialDevices);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    const firstOnline = initialDevices.find((d) =>
      isDeviceOnline(d.last_seen_at)
    );
    return firstOnline?.id ?? initialDevices[0]?.id ?? "";
  });
  const [draft, setDraft] = useState<TermsDraft>(() => {
    const initial =
      initialDevices.find((d) => isDeviceOnline(d.last_seen_at)) ??
      initialDevices[0] ??
      null;
    return mergeTerms(initial);
  });
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const pendingSaveRef = useRef<TermsDraft | null>(null);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null,
    [devices, selectedDeviceId]
  );

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`kiosk_terms_devices:${tenantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "kiosk_devices",
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const added = payload.new as KioskDevice;
            setDevices((prev) =>
              prev.some((d) => d.id === added.id) ? prev : [added, ...prev]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as KioskDevice;
            setDevices((prev) =>
              prev.map((d) => (d.id === updated.id ? updated : d))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id: string };
            setDevices((prev) => prev.filter((d) => d.id !== removed.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  useEffect(() => {
    if (!selectedDevice || isDirty) return;
    const incoming = mergeTerms(selectedDevice);
    if (pendingSaveRef.current) {
      if (!sameTerms(incoming, pendingSaveRef.current)) return;
      pendingSaveRef.current = null;
    }
    setDraft(incoming);
  }, [selectedDevice, isDirty]);

  function handleSelectDevice(nextId: string) {
    pendingSaveRef.current = null;
    setSelectedDeviceId(nextId);
    const nextDev = devices.find((d) => d.id === nextId) ?? null;
    setDraft(mergeTerms(nextDev));
    setIsDirty(false);
  }

  function updateField<K extends keyof TermsDraft>(key: K, value: TermsDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  async function pushTerms(
    targetDevices: KioskDevice[],
    termsPayload: TermsDraft,
    successMsg: string
  ) {
    if (targetDevices.length === 0) return false;
    const results = await Promise.allSettled(
      targetDevices.map(async (dev) => {
        const res = await fetch(`/api/devices/${dev.id}/command`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            commandType: "update_hardware_settings",
            payload: { kioskOptions: termsPayload },
          }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error || `Gagal mengirim ke ${dev.device_name}`);
        }
      })
    );

    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length === targetDevices.length) {
      const firstErr = failed[0] as PromiseRejectedResult;
      showToast(
        firstErr.reason instanceof Error
          ? firstErr.reason.message
          : "Gagal mengirim Syarat Kiosk",
        "error"
      );
      return false;
    }

    if (failed.length > 0) {
      showToast(
        `${targetDevices.length - failed.length} perangkat diperbarui, ${failed.length} gagal.`,
        "warning"
      );
      return true;
    }

    showToast(successMsg, "success");
    return true;
  }

  async function handleSaveToSelected() {
    if (!selectedDevice) return;
    setIsSaving(true);
    try {
      const payload: TermsDraft = {
        ...draft,
        termsTitle: draft.termsTitle.trim() || DEFAULT_TERMS.termsTitle,
      };
      const ok = await pushTerms(
        [selectedDevice],
        payload,
        `Syarat Kiosk dikirim ke ${selectedDevice.device_name}.`
      );
      if (ok) {
        pendingSaveRef.current = payload;
        setDraft(payload);
        setIsDirty(false);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleApplyToAllOnline() {
    const onlineDevices = devices.filter((d) => isDeviceOnline(d.last_seen_at));
    if (onlineDevices.length === 0) {
      showToast("Tidak ada perangkat kiosk yang sedang online.", "warning");
      return;
    }
    setIsSaving(true);
    try {
      const payload: TermsDraft = {
        ...draft,
        termsTitle: draft.termsTitle.trim() || DEFAULT_TERMS.termsTitle,
      };
      const ok = await pushTerms(
        onlineDevices,
        payload,
        `Syarat Kiosk dikirim ke ${onlineDevices.length} perangkat online.`
      );
      if (ok) {
        pendingSaveRef.current = payload;
        setDraft(payload);
        setIsDirty(false);
      }
    } finally {
      setIsSaving(false);
    }
  }

  if (devices.length === 0) {
    return (
      <div className="rounded-[16px] border border-border bg-card p-8 text-center">
        <MonitorSmartphone className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
        <p className="text-base font-bold text-foreground">
          Belum ada perangkat kiosk terdaftar
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Daftarkan dan hubungkan aplikasi desktop iBooth terlebih dahulu agar Syarat Kiosk dapat disinkronkan.
        </p>
        <div className="mt-4">
          <Button asChild>
            <Link href="/dashboard/devices">Buka Halaman Perangkat</Link>
          </Button>
        </div>
      </div>
    );
  }

  const onlineSelected = selectedDevice
    ? isDeviceOnline(selectedDevice.last_seen_at)
    : false;
  const hasKioskSnapshot = Boolean(selectedDevice?.hardware_config?.kioskOptions);

  return (
    <div className="flex flex-col gap-6 pb-10">
      <div className="flex flex-col gap-3 rounded-[16px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                onlineSelected ? "bg-[hsl(var(--ok-fg))]" : "bg-muted-foreground/40"
              }`}
            />
            Perangkat Target
          </div>
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <select
              value={selectedDevice?.id ?? ""}
              onChange={(e) => handleSelectDevice(e.target.value)}
              className="h-10 w-full cursor-pointer appearance-none rounded-[10px] border border-input bg-background pl-3 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {devices.map((d) => {
                const online = isDeviceOnline(d.last_seen_at);
                return (
                  <option key={d.id} value={d.id}>
                    {d.device_name} ({online ? "Online" : "Offline"})
                  </option>
                );
              })}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          {!hasKioskSnapshot && (
            <span className="text-xs text-muted-foreground">
              Menunggu heartbeat opsi kiosk pertama (menampilkan default)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {devices.length > 1 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={handleApplyToAllOnline}
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Mengirim ke kiosk...
                </>
              ) : (
                "Terapkan ke Semua Online"
              )}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={isSaving || !selectedDevice}
            onClick={handleSaveToSelected}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isDirty ? (
              <Save className="h-4 w-4" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {isSaving ? "Mengirim ke kiosk..." : "Terapkan ke Kiosk"}
          </Button>
        </div>
      </div>

      <HigSettingsSection
        title="Syarat Kiosk"
        footer="Persetujuan Syarat & Privasi diminta di awal sesi. Tamu perlu menggulir sampai bawah untuk menyetujui."
      >
        <HigSettingsRow
          htmlFor="kiosk-terms-enabled"
          icon={<FileText className="h-4 w-4" />}
          label="Require Terms & Privacy Acceptance"
        >
          <HigSwitch
            id="kiosk-terms-enabled"
            checked={draft.termsEnabled}
            onChange={(checked) => updateField("termsEnabled", checked)}
          />
        </HigSettingsRow>

        {draft.termsEnabled && (
          <>
            <HigSettingsRow htmlFor="kiosk-terms-title" label="Screen Title">
              <div className="w-full sm:w-64">
                <Input
                  id="kiosk-terms-title"
                  type="text"
                  placeholder="Terms & Privacy"
                  value={draft.termsTitle}
                  onChange={(e) => updateField("termsTitle", e.target.value)}
                />
              </div>
            </HigSettingsRow>

            <HigSettingsRow
              htmlFor="kiosk-terms-markdown"
              label="Custom Terms & Privacy Markdown (optional)"
              stacked
            >
              <textarea
                id="kiosk-terms-markdown"
                rows={4}
                placeholder="Leave empty to use the built-in iBooth Terms of Service & Privacy Policy."
                value={draft.customTermsMarkdown}
                onChange={(e) =>
                  updateField("customTermsMarkdown", e.target.value)
                }
                className="w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </HigSettingsRow>
          </>
        )}
      </HigSettingsSection>

      {isDirty && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-primary/30 bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
          <p className="text-sm font-semibold text-foreground">
            Ada perubahan Syarat Kiosk yang belum diterapkan ke{" "}
            <span className="text-primary">{selectedDevice?.device_name}</span>.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => {
                pendingSaveRef.current = null;
                setDraft(mergeTerms(selectedDevice));
                setIsDirty(false);
              }}
            >
              Batalkan
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={handleSaveToSelected}
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isSaving ? "Mengirim ke kiosk..." : "Terapkan ke Kiosk"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
