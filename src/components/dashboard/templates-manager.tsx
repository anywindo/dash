"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  Cloud,
  Copy,
  Globe,
  HardDrive,
  LayoutTemplate,
  MonitorSmartphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { CANVAS_PRESETS, getCanvasPreset } from "@/lib/templates";
import { isDeviceOnline } from "@/lib/utils";
import type {
  CloudTemplate,
  KioskDevice,
  TemplateSlot,
  TemplateSyncMode,
  TenantTemplate,
} from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

type TabMode = "local" | "cloud";

function TemplateCardPreview({
  width,
  height,
  backgroundColor,
  frameImageUrl,
  slots,
}: {
  width: number;
  height: number;
  backgroundColor?: string;
  frameImageUrl: string | null;
  slots: TemplateSlot[];
}) {
  const safeW = Math.max(100, width || 602);
  const safeH = Math.max(100, height || 1795);

  return (
    <div className="relative flex h-48 w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary/70 p-3">
      <div
        className="relative max-h-full max-w-full overflow-hidden rounded shadow-sm"
        style={{
          aspectRatio: `${safeW} / ${safeH}`,
          height: safeH >= safeW ? "100%" : "auto",
          width: safeW > safeH ? "100%" : "auto",
          backgroundColor: backgroundColor || "#ffffff",
        }}
      >
        {slots.map((slot, idx) => (
          <div
            key={slot.id || idx}
            className="absolute border border-primary/50 bg-primary/15"
            style={{
              left: `${(slot.x / safeW) * 100}%`,
              top: `${(slot.y / safeH) * 100}%`,
              width: `${(slot.width / safeW) * 100}%`,
              height: `${(slot.height / safeH) * 100}%`,
              borderRadius: slot.radius ? `${Math.min(12, slot.radius / 4)}px` : undefined,
            }}
          />
        ))}
        {frameImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={frameImageUrl}
            alt="Frame preview"
            className="relative z-10 h-full w-full object-contain"
          />
        )}
      </div>
    </div>
  );
}

export function TemplatesManager({
  initialTab = "local",
  initialLocalTemplates,
  initialCloudTemplates,
  devices,
  cloudinaryConfigured,
}: {
  initialTab?: TabMode;
  initialLocalTemplates: TenantTemplate[];
  initialCloudTemplates: CloudTemplate[];
  devices: KioskDevice[];
  cloudinaryConfigured: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabMode>(initialTab);
  const [localTemplates, setLocalTemplates] = useState<TenantTemplate[]>(
    initialLocalTemplates
  );
  const [cloudTemplates, setCloudTemplates] = useState<CloudTemplate[]>(
    initialCloudTemplates
  );
  const [search, setSearch] = useState("");
  const [presetFilter, setPresetFilter] = useState("all");
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingDeviceId, setSyncingDeviceId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const refreshTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setLocalTemplates(initialLocalTemplates);
  }, [initialLocalTemplates]);

  useEffect(() => {
    return () => {
      for (const timerId of refreshTimersRef.current) {
        window.clearTimeout(timerId);
      }
      refreshTimersRef.current = [];
    };
  }, []);

  // Sync Target modal state
  const [targetModalTpl, setTargetModalTpl] = useState<TenantTemplate | null>(
    null
  );
  const [targetIsActive, setTargetIsActive] = useState(true);
  const [targetSyncMode, setTargetSyncMode] = useState<TemplateSyncMode>("all");
  const [targetDeviceIds, setTargetDeviceIds] = useState<string[]>([]);
  const [savingTarget, setSavingTarget] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    scope: TabMode;
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredLocal = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localTemplates.filter((t) => {
      if (presetFilter !== "all" && t.preset_id !== presetFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.theme.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [localTemplates, search, presetFilter]);

  const filteredCloud = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cloudTemplates.filter((t) => {
      if (presetFilter !== "all" && t.preset_id !== presetFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.theme || "").toLowerCase().includes(q) ||
        (t.tags || []).some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [cloudTemplates, search, presetFilter]);

  async function handleSyncDevices(deviceIds?: string[]) {
    if (deviceIds && deviceIds.length === 1) {
      setSyncingDeviceId(deviceIds[0]);
    } else {
      setSyncingAll(true);
    }

    try {
      const res = await fetch("/api/tenant/templates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deviceIds ? { deviceIds } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        syncedDevices?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengirim perintah sinkronisasi.");
      }
      showToast(
        `Sinkronisasi dua arah dikirim ke ${data.syncedDevices ?? 0} perangkat kiosk.`,
        "success"
      );
      router.refresh();

      for (const timerId of refreshTimersRef.current) {
        window.clearTimeout(timerId);
      }
      refreshTimersRef.current = [2500, 6000].map((delayMs) =>
        window.setTimeout(async () => {
          try {
            const tplRes = await fetch("/api/tenant/templates", {
              cache: "no-store",
            });
            if (tplRes.ok) {
              const tplData = (await tplRes.json().catch(() => ({}))) as {
                templates?: TenantTemplate[];
              };
              if (Array.isArray(tplData.templates)) {
                setLocalTemplates(tplData.templates);
              }
            }
          } catch {
            // ignore background refresh error
          } finally {
            router.refresh();
          }
        }, delayMs)
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyinkronkan template.",
        "error"
      );
    } finally {
      setSyncingAll(false);
      setSyncingDeviceId(null);
    }
  }

  function openTargetModal(tpl: TenantTemplate) {
    setTargetModalTpl(tpl);
    setTargetIsActive(tpl.is_active);
    setTargetSyncMode(tpl.sync_mode);
    setTargetDeviceIds(tpl.target_device_ids || []);
  }

  async function handleSaveTarget() {
    if (!targetModalTpl) return;
    setSavingTarget(true);
    try {
      const res = await fetch(
        `/api/tenant/templates/${encodeURIComponent(targetModalTpl.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            is_active: targetIsActive,
            sync_mode: targetSyncMode,
            target_device_ids: targetDeviceIds,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        template?: TenantTemplate;
        error?: string;
      };
      if (!res.ok || !data.template) {
        throw new Error(data.error || "Gagal menyimpan target kiosk.");
      }
      setLocalTemplates((prev) =>
        prev.map((item) => (item.id === data.template!.id ? data.template! : item))
      );
      setTargetModalTpl(null);
      showToast("Pengaturan target kiosk diperbarui.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan.",
        "error"
      );
    } finally {
      setSavingTarget(false);
    }
  }

  async function handleDuplicateLocal(tpl: TenantTemplate) {
    setBusyId(tpl.id);
    try {
      const res = await fetch("/api/tenant/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${tpl.name} (Salinan)`,
          description: tpl.description,
          preset_id: tpl.preset_id,
          dpi: tpl.dpi,
          width: tpl.width,
          height: tpl.height,
          bleed: tpl.bleed,
          background_color: tpl.background_color,
          slots: tpl.slots,
          layers: tpl.layers,
          frame_image_url: tpl.frame_image_url,
          tags: tpl.tags,
          theme: tpl.theme,
          color_style: tpl.color_style,
          is_active: tpl.is_active,
          sync_mode: tpl.sync_mode,
          target_device_ids: tpl.target_device_ids,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        template?: TenantTemplate;
        error?: string;
      };
      if (!res.ok || !data.template) {
        throw new Error(data.error || "Gagal menduplikasi template.");
      }
      setLocalTemplates((prev) => [data.template!, ...prev]);
      showToast("Template lokal berhasil diduplikasi.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menduplikasi template.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handlePublishToCloud(tpl: TenantTemplate) {
    setBusyId(tpl.id);
    try {
      const res = await fetch(
        `/api/tenant/templates/${encodeURIComponent(tpl.id)}/publish`,
        { method: "POST" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        template?: CloudTemplate;
        error?: string;
      };
      if (!res.ok || !data.template) {
        throw new Error(data.error || "Gagal mempublikasikan ke cloud.");
      }
      setCloudTemplates((prev) => [data.template!, ...prev]);
      showToast("Template dipublikasikan ke Cloud!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mempublikasikan ke cloud.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyToLocal(tpl: CloudTemplate) {
    setBusyId(tpl.id);
    try {
      const res = await fetch(
        `/api/cloud-templates/${encodeURIComponent(tpl.id)}/copy-local`,
        { method: "POST" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        template?: TenantTemplate;
        error?: string;
      };
      if (!res.ok || !data.template) {
        throw new Error(data.error || "Gagal menyalin ke lokal.");
      }
      setLocalTemplates((prev) => [data.template!, ...prev]);
      setTab("local");
      showToast("Template disalin ke Template Lokal / Kiosk.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyalin ke lokal.",
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.scope === "local"
          ? `/api/tenant/templates/${encodeURIComponent(deleteTarget.id)}`
          : `/api/cloud-templates/${encodeURIComponent(deleteTarget.id)}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus template.");
      }
      if (deleteTarget.scope === "local") {
        setLocalTemplates((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      } else {
        setCloudTemplates((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      }
      setDeleteTarget(null);
      showToast("Template dihapus.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghapus template.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {!cloudinaryConfigured && (
        <div className="alert alert-warn">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Variabel lingkungan <code>CLOUDINARY_CLOUD_NAME</code> dan{" "}
            <code>CLOUDINARY_UPLOAD_PRESET</code> belum dikonfigurasi di{" "}
            <code>.env.local</code>. Unggah gambar frame akan gagal hingga
            variabel Cloudinary disalin dari <code>ibooth_revamp</code>.
          </span>
        </div>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3.5 p-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, tema, atau tag..."
                className="pl-9"
              />
            </div>

            <div className="relative sm:w-56">
              <select
                aria-label="Filter ukuran template"
                value={presetFilter}
                onChange={(e) => setPresetFilter(e.target.value)}
                className="h-10 w-full cursor-pointer appearance-none rounded-[10px] border border-input bg-background pl-3 pr-9 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Ukuran</option>
                {CANVAS_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTab("local")}
                className={`touch-filter-pill ${tab === "local" ? "is-active" : ""}`}
              >
                Lokal / Kiosk ({localTemplates.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("cloud")}
                className={`touch-filter-pill ${tab === "cloud" ? "is-active" : ""}`}
              >
                Cloud Publik ({cloudTemplates.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "local" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={syncingAll || devices.length === 0}
                  onClick={() => void handleSyncDevices()}
                  className="h-10 shrink-0 rounded-[10px] px-3.5"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncingAll ? "animate-spin" : ""}`}
                  />
                  {syncingAll ? "Menyinkronkan..." : "Sinkronkan Dua Arah"}
                </Button>
              )}
              <Button
                asChild
                size="sm"
                className="h-10 shrink-0 rounded-[10px] px-4"
              >
                <Link href={`/dashboard/templates/editor?scope=${tab}&new=1`}>
                  <Plus className="h-4 w-4" />
                  {tab === "local"
                    ? "Buat Template Lokal"
                    : "Buat Template Cloud"}
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {tab === "local" ? (
        <div className="space-y-5">
          {/* Device Sync Status Strip */}
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <MonitorSmartphone className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      Status Sinkronisasi Kiosk ({devices.length} perangkat)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Template lokal disimpan privat untuk tenant ini dan
                      di-cache offline di mesin kiosk.
                    </p>
                  </div>
                </div>
              </div>

              {devices.length > 0 && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {devices.map((device) => {
                    const online = isDeviceOnline(device.last_seen_at);
                    const reportedLocal =
                      device.hardware_config?.localTemplates ?? [];
                    const managedCount = reportedLocal.filter(
                      (t) => t.managedByDash
                    ).length;

                    return (
                      <div
                        key={device.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                online ? "bg-emerald-500" : "bg-muted-foreground/40"
                              }`}
                            />
                            <span className="truncate text-xs font-bold text-foreground">
                              {device.device_name}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {reportedLocal.length} lokal · {managedCount} tersinkron Dash
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={syncingDeviceId === device.id}
                          onClick={() => void handleSyncDevices([device.id])}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              syncingDeviceId === device.id ? "animate-spin" : ""
                            }`}
                          />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {filteredLocal.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <HardDrive className="h-10 w-10 text-muted-foreground/50" />
                <div>
                  <p className="text-base font-bold text-foreground">
                    Belum ada Template Lokal / Kiosk
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Buat template privat untuk event atau studio Anda, lalu
                    sinkronkan ke perangkat kiosk.
                  </p>
                </div>
                <Button asChild size="sm" className="h-10 rounded-[10px] px-4">
                  <Link href="/dashboard/templates/editor?scope=local&new=1">
                    <Plus className="h-4 w-4" />
                    Buat Template Lokal
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLocal.map((tpl) => {
                const preset = getCanvasPreset(tpl.preset_id);
                const syncLabel = !tpl.is_active
                  ? "Nonaktif"
                  : tpl.sync_mode === "all"
                    ? "Semua Kiosk"
                    : tpl.sync_mode === "selected"
                      ? `${tpl.target_device_ids.length} Kiosk`
                      : "Draft";

                return (
                  <Card key={tpl.id} className="overflow-hidden">
                    <CardContent className="space-y-3 p-4">
                      <TemplateCardPreview
                        width={tpl.width}
                        height={tpl.height}
                        backgroundColor={tpl.background_color}
                        frameImageUrl={tpl.frame_image_url}
                        slots={tpl.slots || []}
                      />

                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-foreground">
                            {tpl.name}
                          </h3>
                          <Badge
                            variant={
                              !tpl.is_active || tpl.sync_mode === "none"
                                ? "outline"
                                : "secondary"
                            }
                          >
                            {syncLabel}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {preset.name} · {tpl.slots?.length || 0} slot ·{" "}
                          {tpl.theme}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button asChild size="sm" className="flex-1">
                          <Link
                            href={`/dashboard/templates/editor?scope=local&id=${encodeURIComponent(
                              tpl.id
                            )}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title="Atur Target Kiosk"
                          onClick={() => openTargetModal(tpl)}
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title="Duplikat"
                          disabled={busyId === tpl.id}
                          onClick={() => void handleDuplicateLocal(tpl)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title="Publikasikan ke Cloud"
                          disabled={busyId === tpl.id}
                          onClick={() => void handlePublishToCloud(tpl)}
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title="Hapus Template"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setDeleteTarget({
                              scope: "local",
                              id: tpl.id,
                              name: tpl.name,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="alert alert-ok">
            <Globe className="h-4 w-4 shrink-0" />
            <span>
              Template Cloud terhubung langsung ke akun Supabase Anda dan
              tampil di katalog publik iBooth. Gunakan{" "}
              <strong>Salin ke Lokal</strong> jika ingin menjadikannya privat
              untuk kiosk Anda.
            </span>
          </div>

          {filteredCloud.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <Cloud className="h-10 w-10 text-muted-foreground/50" />
                <div>
                  <p className="text-base font-bold text-foreground">
                    Belum ada Template Cloud di akun ini
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Template yang Anda buat di editor cloud iBooth akan muncul
                    di sini secara otomatis.
                  </p>
                </div>
                <Button asChild size="sm" className="h-10 rounded-[10px] px-4">
                  <Link href="/dashboard/templates/editor?scope=cloud&new=1">
                    <Plus className="h-4 w-4" />
                    Buat Template Cloud
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCloud.map((tpl) => {
                const preset = getCanvasPreset(tpl.preset_id);
                return (
                  <Card key={tpl.id} className="overflow-hidden">
                    <CardContent className="space-y-3 p-4">
                      <TemplateCardPreview
                        width={tpl.width}
                        height={tpl.height}
                        frameImageUrl={tpl.frame_image_url}
                        slots={tpl.slots || []}
                      />

                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-foreground">
                            {tpl.name}
                          </h3>
                          <Badge variant="secondary">
                            {tpl.theme || "General"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {preset.name} · {tpl.slots?.length || 0} slot
                          {typeof tpl.usage_count === "number"
                            ? ` · ${tpl.usage_count} dipakai`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button asChild size="sm" className="flex-1">
                          <Link
                            href={`/dashboard/templates/editor?scope=cloud&id=${encodeURIComponent(
                              tpl.id
                            )}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === tpl.id}
                          onClick={() => void handleCopyToLocal(tpl)}
                        >
                          <LayoutTemplate className="h-3.5 w-3.5" />
                          <span>Salin ke Lokal</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          title="Hapus Template Cloud"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setDeleteTarget({
                              scope: "cloud",
                              id: tpl.id,
                              name: tpl.name,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Kiosk Sync Target Dialog */}
      <Dialog
        open={Boolean(targetModalTpl)}
        onOpenChange={(open) => {
          if (!open) setTargetModalTpl(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Target Sinkronisasi Kiosk</DialogTitle>
            <DialogDescription>
              Atur perangkat mana yang akan menerima template{" "}
              <strong>{targetModalTpl?.name}</strong> saat sinkronisasi.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={targetIsActive}
                onChange={(e) => setTargetIsActive(e.target.checked)}
              />
              <span>Template aktif di katalog kiosk</span>
            </label>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">
                Mode Distribusi
              </label>
              <div className="relative">
                <select
                  value={targetSyncMode}
                  onChange={(e) =>
                    setTargetSyncMode(e.target.value as TemplateSyncMode)
                  }
                  className="h-10 w-full cursor-pointer appearance-none rounded-[10px] border border-input bg-background pl-3 pr-9 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="all">Semua Kiosk Tenant</option>
                  <option value="selected">Kiosk Tertentu</option>
                  <option value="none">Draft (Jangan Sinkronkan)</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
            </div>

            {targetSyncMode === "selected" && (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border bg-secondary/40 p-3">
                {devices.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada perangkat kiosk terdaftar.
                  </p>
                ) : (
                  devices.map((d) => (
                    <label
                      key={d.id}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={targetDeviceIds.includes(d.id)}
                        onChange={() =>
                          setTargetDeviceIds((prev) =>
                            prev.includes(d.id)
                              ? prev.filter((id) => id !== d.id)
                              : [...prev, d.id]
                          )
                        }
                      />
                      <span>{d.device_name}</span>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTargetModalTpl(null)}
              disabled={savingTarget}
            >
              Batal
            </Button>
            <Button onClick={() => void handleSaveTarget()} disabled={savingTarget}>
              {savingTarget ? "Menyimpan..." : "Simpan Target"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Template?</DialogTitle>
            <DialogDescription>
              Template <strong>{deleteTarget?.name}</strong> akan dihapus permanen
              {deleteTarget?.scope === "local"
                ? " dari daftar template lokal tenant."
                : " dari katalog Cloud iBooth."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
            >
              {deleting ? "Menghapus..." : "Hapus Permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
