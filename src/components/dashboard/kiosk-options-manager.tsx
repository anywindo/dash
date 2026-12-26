"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  Home,
  Loader2,
  Maximize2,
  Minimize2,
  MonitorSmartphone,
  RotateCcw,
  Save,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isDeviceOnline } from "@/lib/utils";
import type { DeviceKioskOptions, KioskDevice } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import {
  HigSettingsRow,
  HigSettingsSection,
  HigSwitch,
} from "@/components/ui/hig-settings";

const DEFAULT_KIOSK_OPTIONS: DeviceKioskOptions = {
  kioskActive: false,
  sessionDurationMinutes: 10,
  maxPrintCopies: 0,
  termsEnabled: true,
  termsTitle: "Terms & Privacy",
  customTermsMarkdown: "",
  disableLogin: true,
  disableEditing: true,
  disableLanguageSwitch: false,
  disableThemeSwitch: false,
  disableTutorial: false,
  disableCloudTemplates: false,
  disableCatalogFilters: false,
  disableTemplateSocial: false,
  allowBackToCatalog: false,
  disableCameraSelect: true,
  disableEffects: false,
  disableRetake: false,
  disableMirrorToggle: false,
  disableTimerControl: false,
  disableAutoMode: false,
  disablePrinting: false,
  disableQrShare: false,
  allowDirectDownload: false,
  disableLiveOutputs: false,
  disableBackToBooth: false,
};

type BoolOptionKey = {
  [K in keyof DeviceKioskOptions]-?: DeviceKioskOptions[K] extends boolean | undefined
    ? K
    : never;
}[keyof DeviceKioskOptions];

const RESTRICTION_RESET_VALUES: Pick<
  DeviceKioskOptions,
  | "disableLogin"
  | "disableEditing"
  | "disableLanguageSwitch"
  | "disableThemeSwitch"
  | "disableTutorial"
  | "disableCloudTemplates"
  | "disableCatalogFilters"
  | "disableTemplateSocial"
  | "allowBackToCatalog"
  | "disableCameraSelect"
  | "disableEffects"
  | "disableRetake"
  | "disableMirrorToggle"
  | "disableTimerControl"
  | "disableAutoMode"
  | "disablePrinting"
  | "disableQrShare"
  | "allowDirectDownload"
  | "disableLiveOutputs"
  | "disableBackToBooth"
> = {
  disableLogin: true,
  disableEditing: true,
  disableLanguageSwitch: false,
  disableThemeSwitch: false,
  disableTutorial: false,
  disableCloudTemplates: false,
  disableCatalogFilters: false,
  disableTemplateSocial: false,
  allowBackToCatalog: false,
  disableCameraSelect: true,
  disableEffects: false,
  disableRetake: false,
  disableMirrorToggle: false,
  disableTimerControl: false,
  disableAutoMode: false,
  disablePrinting: false,
  disableQrShare: false,
  allowDirectDownload: false,
  disableLiveOutputs: false,
  disableBackToBooth: false,
};

function mergeKioskOptions(device?: KioskDevice | null): DeviceKioskOptions {
  return {
    ...DEFAULT_KIOSK_OPTIONS,
    ...(device?.hardware_config?.kioskOptions ?? {}),
  };
}

function sameKioskOptions(left: DeviceKioskOptions, right: DeviceKioskOptions): boolean {
  return (Object.keys(DEFAULT_KIOSK_OPTIONS) as Array<keyof DeviceKioskOptions>).every((key) => {
    if (
      key === "kioskActive" ||
      key === "termsEnabled" ||
      key === "termsTitle" ||
      key === "customTermsMarkdown"
    ) {
      return true;
    }
    return left[key] === right[key];
  });
}

export function KioskOptionsManager({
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
  const [draft, setDraft] = useState<DeviceKioskOptions>(() => {
    const initial =
      initialDevices.find((d) => isDeviceOnline(d.last_seen_at)) ??
      initialDevices[0] ??
      null;
    return mergeKioskOptions(initial);
  });
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingMode, setIsTogglingMode] = useState(false);
  const [isResettingHome, setIsResettingHome] = useState(false);
  const [confirmResetHome, setConfirmResetHome] = useState(false);
  const pendingSaveRef = useRef<DeviceKioskOptions | null>(null);

  const selectedDevice = useMemo(
    () => devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null,
    [devices, selectedDeviceId]
  );

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`kiosk_options_devices:${tenantId}`)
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
    const incoming = mergeKioskOptions(selectedDevice);
    if (pendingSaveRef.current) {
      if (!sameKioskOptions(incoming, pendingSaveRef.current)) return;
      pendingSaveRef.current = null;
    }
    setDraft(incoming);
  }, [selectedDevice, isDirty]);

  function handleSelectDevice(nextId: string) {
    pendingSaveRef.current = null;
    setSelectedDeviceId(nextId);
    const nextDev = devices.find((d) => d.id === nextId) ?? null;
    setDraft(mergeKioskOptions(nextDev));
    setIsDirty(false);
  }

  function updateField<K extends keyof DeviceKioskOptions>(
    key: K,
    value: DeviceKioskOptions[K]
  ) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  function toggleBool(key: BoolOptionKey, next: boolean) {
    updateField(key, next);
  }

  async function pushKioskOptions(
    targetDevices: KioskDevice[],
    kioskOptionsPayload: Partial<DeviceKioskOptions>,
    successMsg: string
  ) {
    if (targetDevices.length === 0) return;
    const results = await Promise.allSettled(
      targetDevices.map(async (dev) => {
        const res = await fetch(`/api/devices/${dev.id}/command`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            commandType: "update_hardware_settings",
            payload: { kioskOptions: kioskOptionsPayload },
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
          : "Gagal mengirim opsi Mode Kiosk",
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
      const {
        kioskActive: _omitActive,
        termsEnabled: _omitTermsEnabled,
        termsTitle: _omitTermsTitle,
        customTermsMarkdown: _omitTermsMarkdown,
        ...optionsWithoutActive
      } = draft;
      const ok = await pushKioskOptions(
        [selectedDevice],
        optionsWithoutActive,
        `Opsi Mode Kiosk dikirim ke ${selectedDevice.device_name}.`
      );
      if (ok) {
        pendingSaveRef.current = mergeKioskOptions({
          hardware_config: { kioskOptions: draft },
        } as KioskDevice);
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
      const {
        kioskActive: _omitActive,
        termsEnabled: _omitTermsEnabled,
        termsTitle: _omitTermsTitle,
        customTermsMarkdown: _omitTermsMarkdown,
        ...optionsWithoutActive
      } = draft;
      const ok = await pushKioskOptions(
        onlineDevices,
        optionsWithoutActive,
        `Opsi Mode Kiosk dikirim ke ${onlineDevices.length} perangkat online.`
      );
      if (ok) {
        pendingSaveRef.current = mergeKioskOptions({
          hardware_config: { kioskOptions: draft },
        } as KioskDevice);
        setIsDirty(false);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleKioskActive() {
    if (!selectedDevice) return;
    const nextActive = !Boolean(draft.kioskActive);
    setIsTogglingMode(true);
    try {
      const ok = await pushKioskOptions(
        [selectedDevice],
        { kioskActive: nextActive },
        nextActive
          ? `Perintah Masuk Mode Kiosk dikirim ke ${selectedDevice.device_name}.`
          : `Perintah Keluar Mode Kiosk dikirim ke ${selectedDevice.device_name}.`
      );
      if (ok) {
        setDraft((prev) => ({ ...prev, kioskActive: nextActive }));
      }
    } finally {
      setIsTogglingMode(false);
    }
  }

  async function handleResetToHomepage() {
    if (!selectedDevice || !draft.kioskActive) return;
    setIsResettingHome(true);
    try {
      const res = await fetch(`/api/devices/${selectedDevice.id}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commandType: "reset_to_idle" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Gagal mereset layar ${selectedDevice.device_name}`);
      }
      setConfirmResetHome(false);
      showToast(
        `Perintah reset ke beranda dikirim ke ${selectedDevice.device_name}.`,
        "success"
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Gagal mereset layar kiosk",
        "error"
      );
    } finally {
      setIsResettingHome(false);
    }
  }

  function handleResetDefaults() {
    setDraft((prev) => ({
      ...prev,
      ...RESTRICTION_RESET_VALUES,
    }));
    setIsDirty(true);
  }

  if (devices.length === 0) {
    return (
      <div className="rounded-[16px] border border-border bg-card p-8 text-center">
        <MonitorSmartphone className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
        <p className="text-base font-bold text-foreground">
          Belum ada perangkat kiosk terdaftar
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Daftarkan dan hubungkan aplikasi desktop iBooth terlebih dahulu agar opsi Mode Kiosk dapat disinkronkan.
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
      {/* Device Target Bar */}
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

      {/* 1. MODE KIOSK */}
      <HigSettingsSection
        title="Mode Kiosk"
        footer="Setelan: Ctrl+Shift+S di Windows/Linux, Cmd+Shift+S di macOS. Timer dijeda selama di Setelan."
      >
        <HigSettingsRow
          label={
            <span>
              Status:{" "}
              <span
                className={
                  draft.kioskActive
                    ? "text-[hsl(var(--ok-fg))]"
                    : "text-muted-foreground"
                }
              >
                {draft.kioskActive ? "Aktif" : "Mati"}
              </span>
            </span>
          }
          description="Kunci iBooth dalam mode layar penuh agar tidak bisa diminimize atau ditutup."
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            {draft.kioskActive && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  isResettingHome || isTogglingMode || !selectedDevice
                }
                onClick={() => setConfirmResetHome(true)}
              >
                {isResettingHome ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Mengirim...
                  </>
                ) : (
                  <>
                    <Home className="h-4 w-4" />
                    Reset ke Beranda
                  </>
                )}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={draft.kioskActive ? "outline" : "default"}
              disabled={isTogglingMode || isResettingHome || !selectedDevice}
              onClick={handleToggleKioskActive}
            >
              {isTogglingMode ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Mengirim ke kiosk...
                </>
              ) : draft.kioskActive ? (
                <>
                  <Minimize2 className="h-4 w-4" />
                  Keluar Mode Kiosk
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4" />
                  Masuk Mode Kiosk
                </>
              )}
            </Button>
          </div>
        </HigSettingsRow>
      </HigSettingsSection>

      <Dialog
        open={confirmResetHome}
        onOpenChange={(open) => {
          if (!isResettingHome) setConfirmResetHome(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset ke Beranda?</DialogTitle>
            <DialogDescription>
              Sesi aktif di {selectedDevice?.device_name ?? "kiosk"} akan
              dibatalkan dan layar dikembalikan ke tampilan awal.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isResettingHome}
              onClick={() => setConfirmResetHome(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={isResettingHome}
              onClick={handleResetToHomepage}
            >
              {isResettingHome ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Mengirim...
                </>
              ) : (
                "Reset ke Beranda"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. SESI KIOSK */}
      <HigSettingsSection
        title="Sesi Kiosk"
        footer="Atur durasi sesi dan batas cetak. Timer baru mulai setelah masuk ke antarmuka utama."
      >
        <HigSettingsRow
          htmlFor="kiosk-session-timer"
          label="Timer Sesi (menit)"
          description="0 = tanpa batas (timer disembunyikan). Peringatan muncul saat tersisa 2 menit dan 1 menit."
        >
          <div className="w-24">
            <Input
              id="kiosk-session-timer"
              type="number"
              min={0}
              max={120}
              value={draft.sessionDurationMinutes}
              onChange={(e) => {
                const n = Number(e.target.value);
                updateField(
                  "sessionDurationMinutes",
                  Number.isFinite(n) ? Math.min(120, Math.max(0, Math.round(n))) : 0
                );
              }}
            />
          </div>
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-max-print"
          label="Maks. Jumlah Cetak"
          description="0 = tanpa batas. Tombol cetak terkunci setelah mencetak untuk mencegah cetak ganda."
        >
          <div className="w-24">
            <Input
              id="kiosk-max-print"
              type="number"
              min={0}
              max={20}
              value={draft.maxPrintCopies}
              onChange={(e) => {
                const n = Number(e.target.value);
                updateField(
                  "maxPrintCopies",
                  Number.isFinite(n) ? Math.min(20, Math.max(0, Math.round(n))) : 0
                );
              }}
            />
          </div>
        </HigSettingsRow>
      </HigSettingsSection>

      {/* 3. AKSES & HEADER */}
      <HigSettingsSection
        title="Akses & Header"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefaults}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </Button>
        }
        footer="Atur fitur dan kontrol mana yang disembunyikan atau diizinkan saat Mode Kiosk aktif. Keluar dari Mode Kiosk akan memulihkan akses penuh."
      >
        <HigSettingsRow
          htmlFor="kiosk-disable-login"
          label="Nonaktifkan Login & Menu Akun"
          description="Sembunyikan tombol Login / Akun di header dan blokir /auth saat Mode Kiosk aktif. Gunakan Ctrl/Cmd+Shift+S untuk membuka Setelan."
        >
          <HigSwitch
            id="kiosk-disable-login"
            checked={draft.disableLogin}
            onChange={(checked) => toggleBool("disableLogin", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-editing"
          label="Nonaktifkan Edit & Editor"
          description='Sembunyikan tombol "Template Baru", Edit, Hapus, dan tombol buka editor serta blokir akses ke editor template saat Mode Kiosk aktif.'
        >
          <HigSwitch
            id="kiosk-disable-editing"
            checked={draft.disableEditing}
            onChange={(checked) => toggleBool("disableEditing", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-lang"
          label="Sembunyikan Pengalih Bahasa"
          description="Sembunyikan tombol bahasa EN / ID di header selama Mode Kiosk."
        >
          <HigSwitch
            id="kiosk-disable-lang"
            checked={draft.disableLanguageSwitch}
            onChange={(checked) => toggleBool("disableLanguageSwitch", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-theme"
          label="Sembunyikan Pengalih Tema"
          description="Sembunyikan tombol tema terang / gelap di header selama Mode Kiosk."
        >
          <HigSwitch
            id="kiosk-disable-theme"
            checked={draft.disableThemeSwitch}
            onChange={(checked) => toggleBool("disableThemeSwitch", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-tutorial"
          label="Nonaktifkan Tutorial Panduan"
          description="Cegah tutorial muncul otomatis untuk tamu dan sembunyikan tombol Bantuan di header."
        >
          <HigSwitch
            id="kiosk-disable-tutorial"
            checked={draft.disableTutorial}
            onChange={(checked) => toggleBool("disableTutorial", checked)}
          />
        </HigSettingsRow>
      </HigSettingsSection>

      {/* 5. KATALOG & NAVIGASI */}
      <HigSettingsSection title="Katalog & Navigasi">
        <HigSettingsRow
          htmlFor="kiosk-disable-cloud"
          label="Hanya Template Lokal (Sembunyikan Cloud)"
          description="Kunci katalog ke Template Lokal dan sembunyikan tab Template Cloud selama Mode Kiosk."
        >
          <HigSwitch
            id="kiosk-disable-cloud"
            checked={draft.disableCloudTemplates}
            onChange={(checked) => toggleBool("disableCloudTemplates", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-filters"
          label="Sembunyikan Sidebar Filter & Pencarian"
          description="Sembunyikan sidebar filter dan pencarian di katalog agar tampilan galeri sentuh lebih sederhana."
        >
          <HigSwitch
            id="kiosk-disable-filters"
            checked={draft.disableCatalogFilters}
            onChange={(checked) => toggleBool("disableCatalogFilters", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-social"
          label="Sembunyikan Suka, Rating & Bagikan Template"
          description="Sembunyikan jumlah suka, rating bintang, dan tombol bagikan template di kartu katalog serta panel detail."
        >
          <HigSwitch
            id="kiosk-disable-social"
            checked={draft.disableTemplateSocial}
            onChange={(checked) => toggleBool("disableTemplateSocial", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-allow-back-catalog"
          label="Izinkan Kembali ke Katalog"
          description="Izinkan tamu kembali dari layar Booth atau Pratinjau untuk memilih template lain."
        >
          <HigSwitch
            id="kiosk-allow-back-catalog"
            checked={draft.allowBackToCatalog}
            onChange={(checked) => toggleBool("allowBackToCatalog", checked)}
          />
        </HigSettingsRow>
      </HigSettingsSection>

      {/* 6. KAMERA BOOTH */}
      <HigSettingsSection title="Kamera Booth">
        <HigSettingsRow
          htmlFor="kiosk-disable-cam-select"
          label="Kunci Pemilih Kamera"
          description="Sembunyikan dropdown pemilih kamera di Booth agar tamu tidak mengganti kamera booth."
        >
          <HigSwitch
            id="kiosk-disable-cam-select"
            checked={draft.disableCameraSelect}
            onChange={(checked) => toggleBool("disableCameraSelect", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-effects"
          label="Nonaktifkan Filter & Efek"
          description="Sembunyikan sidebar filter / LUT langsung dan pemilih Duotone di Booth."
        >
          <HigSwitch
            id="kiosk-disable-effects"
            checked={draft.disableEffects}
            onChange={(checked) => toggleBool("disableEffects", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-retake"
          label="Nonaktifkan Foto Ulang & Reset Semua"
          description="Sembunyikan tombol Foto Ulang dan Reset Semua, nonaktifkan pintasan R, serta cegah ketuk slot terisi."
        >
          <HigSwitch
            id="kiosk-disable-retake"
            checked={draft.disableRetake}
            onChange={(checked) => toggleBool("disableRetake", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-mirror"
          label="Sembunyikan Tombol Cermin Kamera"
          description="Sembunyikan tombol cermin horizontal di kontrol kamera Booth."
        >
          <HigSwitch
            id="kiosk-disable-mirror"
            checked={draft.disableMirrorToggle}
            onChange={(checked) => toggleBool("disableMirrorToggle", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-timer-ctrl"
          label="Sembunyikan Kontrol Timer Hitung Mundur"
          description="Sembunyikan tombol durasi hitung mundur (0d / 3d / 5d / 10d) di Booth."
        >
          <HigSwitch
            id="kiosk-disable-timer-ctrl"
            checked={draft.disableTimerControl}
            onChange={(checked) => toggleBool("disableTimerControl", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-auto-mode"
          label="Sembunyikan Mode Foto Otomatis"
          description="Sembunyikan tombol Auto untuk pengambilan foto beruntun otomatis di Booth."
        >
          <HigSwitch
            id="kiosk-disable-auto-mode"
            checked={draft.disableAutoMode}
            onChange={(checked) => toggleBool("disableAutoMode", checked)}
          />
        </HigSettingsRow>
      </HigSettingsSection>

      {/* 7. PRATINJAU, CETAK & BAGIKAN */}
      <HigSettingsSection title="Pratinjau, Cetak & Bagikan">
        <HigSettingsRow
          htmlFor="kiosk-disable-printing"
          label="Nonaktifkan Cetak"
          description="Sembunyikan pengatur jumlah salinan dan tombol Cetak di layar Pratinjau (untuk booth digital/QR saja)."
        >
          <HigSwitch
            id="kiosk-disable-printing"
            checked={draft.disablePrinting}
            onChange={(checked) => toggleBool("disablePrinting", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-qr"
          label="Nonaktifkan Berbagi Kode QR"
          description="Sembunyikan tombol Dapatkan Kode QR di layar Pratinjau (untuk acara cetak saja atau offline)."
        >
          <HigSwitch
            id="kiosk-disable-qr"
            checked={draft.disableQrShare}
            onChange={(checked) => toggleBool("disableQrShare", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-allow-download"
          label="Izinkan Unduh Langsung & Setelan Ekspor"
          description="Tampilkan tombol Unduh, Foto Satuan, dan Setelan Ekspor di layar Pratinjau selama Mode Kiosk."
        >
          <HigSwitch
            id="kiosk-allow-download"
            checked={draft.allowDirectDownload}
            onChange={(checked) => toggleBool("allowDirectDownload", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-live"
          label="Nonaktifkan Live Photo & Loop GIF"
          description="Lewati perekaman/encoding Live Strip MP4, Live Photo, dan Loop GIF agar sesi foto lebih cepat."
        >
          <HigSwitch
            id="kiosk-disable-live"
            checked={draft.disableLiveOutputs}
            onChange={(checked) => toggleBool("disableLiveOutputs", checked)}
          />
        </HigSettingsRow>

        <HigSettingsRow
          htmlFor="kiosk-disable-back-booth"
          label="Nonaktifkan Kembali ke Booth"
          description="Sembunyikan tombol Kembali ke Booth di layar Pratinjau agar tamu tidak kembali memotret ulang."
        >
          <HigSwitch
            id="kiosk-disable-back-booth"
            checked={draft.disableBackToBooth}
            onChange={(checked) => toggleBool("disableBackToBooth", checked)}
          />
        </HigSettingsRow>
      </HigSettingsSection>

      {/* Bottom Save Bar */}
      {isDirty && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-primary/30 bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
          <p className="text-sm font-semibold text-foreground">
            Ada perubahan opsi Mode Kiosk yang belum diterapkan ke{" "}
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
                setDraft(mergeKioskOptions(selectedDevice));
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
