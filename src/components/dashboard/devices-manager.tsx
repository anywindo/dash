"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isWithinOperatingHours } from "@/lib/deviceSchedule";
import { formatIdr, isDeviceOnline } from "@/lib/utils";
import type {
  CommandStatus,
  CommandType,
  DeviceCommand,
  DeviceExportSettings,
  KioskDevice,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HigSwitch } from "@/components/ui/hig-settings";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Gift,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Power,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";

type FleetFilter = "all" | "online" | "offline" | "maintenance" | "low_paper";

type ConfirmAction =
  | { type: "grant_free_session"; device: KioskDevice }
  | { type: "force_logout"; device: KioskDevice }
  | { type: "reload_ui"; device: KioskDevice }
  | { type: "restart_app"; device: KioskDevice }
  | { type: "reset_to_idle"; device: KioskDevice }
  | { type: "test_print"; device: KioskDevice }
  | { type: "unlock_settings"; device: KioskDevice }
  | { type: "unbind"; device: KioskDevice }
  | { type: "fleet_maintenance"; enable: boolean }
  | null;

const COMMAND_TTL_MS = 10 * 60 * 1000;
const AUTO_REFRESH_MS = 15_000;
const PAPER_PRESETS = [100, 300, 700];
const FREE_SESSION_PRESETS = [1, 2, 3];
const DEFAULT_EXPORT_SETTINGS: DeviceExportSettings = {
  format: "png",
  ppi: 300,
  colorMode: "rgb",
  includeBleed: false,
  bleed: 2,
  bleedColor: "#ffffff",
};

function CommandBusyIcon({
  spinning,
  idle,
}: {
  spinning: boolean;
  idle: ReactNode;
}) {
  return spinning ? (
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
  ) : (
    idle
  );
}

function formatCommandLabel(
  commandType: CommandType,
  payload?: Record<string, unknown> | null
): string {
  switch (commandType) {
    case "grant_free_session": {
      const count = Math.max(1, Number(payload?.count) || 1);
      return `${count} Sesi Gratis`;
    }
    case "reset_to_idle":
      return "Reset Layar";
    case "test_print":
      return "Test Print";
    case "test_camera":
      return "Tes Kamera";
    case "reload_ui":
      return "Reload UI";
    case "restart_app":
      return "Restart App";
    case "unlock_settings": {
      const mins = Math.max(1, Number(payload?.minutes) || 5);
      return `Unlock Setelan (${mins} mnt)`;
    }
    case "force_logout":
      return "Force Logout";
    case "update_hardware_settings": {
      if (
        payload?.brandingOptions &&
        !payload?.cameraSettings &&
        !payload?.printerSettings &&
        !payload?.exportSettings &&
        !payload?.kioskOptions
      ) {
        return "Update Branding";
      }
      if (
        payload?.kioskOptions &&
        !payload?.cameraSettings &&
        !payload?.printerSettings &&
        !payload?.exportSettings &&
        !payload?.brandingOptions
      ) {
        return "Update Mode Kiosk";
      }
      if (
        payload?.exportSettings &&
        !payload?.cameraSettings &&
        !payload?.printerSettings &&
        !payload?.kioskOptions &&
        !payload?.brandingOptions
      ) {
        return "Update Setelan Ekspor";
      }
      if (
        payload?.cameraSettings &&
        !payload?.printerSettings &&
        !payload?.exportSettings &&
        !payload?.kioskOptions &&
        !payload?.brandingOptions
      ) {
        return "Update Kamera";
      }
      if (
        payload?.printerSettings &&
        !payload?.cameraSettings &&
        !payload?.exportSettings &&
        !payload?.kioskOptions &&
        !payload?.brandingOptions
      ) {
        return "Update Printer";
      }
      return "Update Hardware";
    }
    case "sync_local_templates":
      return "Sinkronkan Template Lokal";
  }
}

function formatWibTime(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatWibFull(iso: string | null): string {
  if (!iso) return "Belum pernah heartbeat";
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeLastSeen(iso: string | null, nowMs: number): string {
  if (!iso) return "Belum pernah heartbeat";
  const diffSec = Math.floor((nowMs - new Date(iso).getTime()) / 1000);
  if (diffSec < 45) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return formatWibFull(iso);
}

function hardwareTone(status: string): "ok" | "err" | "muted" {
  const s = status.trim().toLowerCase();
  if (s === "ready" || s === "ok" || s === "connected") return "ok";
  if (
    s === "error" ||
    s === "offline" ||
    s === "disconnected" ||
    s === "missing" ||
    s === "busy"
  ) {
    return "err";
  }
  return "muted";
}

function isLowPaper(device: KioskDevice): boolean {
  return device.paper_capacity > 0 && device.paper_capacity - device.print_count <= 15;
}

function formatDiskMb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} GB`;
  }
  return `${mb} MB`;
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec} dtk`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} mnt`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return remMins > 0 ? `${hours}j ${remMins}m` : `${hours}j`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}h ${remHours}j` : `${days}h`;
}

export function DevicesManager({
  tenantId,
  initialDevices,
  initialCommands = [],
}: {
  tenantId: string;
  initialDevices: KioskDevice[];
  initialCommands?: DeviceCommand[];
}) {
  const [devices, setDevices] = useState<KioskDevice[]>(initialDevices);
  const [commands, setCommands] = useState<DeviceCommand[]>(initialCommands);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyCommand, setBusyCommand] = useState<
    CommandType | "cancel" | "unbind" | null
  >(null);
  const [fleetBusy, setFleetBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingDeviceId, setRefreshingDeviceId] = useState<string | null>(
    null
  );
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const refreshInFlightRef = useRef(false);

  const [fleetFilter, setFleetFilter] = useState<FleetFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [consoleOpenById, setConsoleOpenById] = useState<
    Record<string, boolean>
  >({});

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [editDevice, setEditDevice] = useState<KioskDevice | null>(null);
  const [editName, setEditName] = useState("");
  const [editPaperCapacity, setEditPaperCapacity] = useState("0");
  const [editMaintMsg, setEditMaintMsg] = useState("");
  const [editPriceOverride, setEditPriceOverride] = useState("");
  const [editReprintPriceOverride, setEditReprintPriceOverride] = useState("");
  const [editOperatingHoursEnabled, setEditOperatingHoursEnabled] =
    useState(false);
  const [editOpenTime, setEditOpenTime] = useState("09:00");
  const [editCloseTime, setEditCloseTime] = useState("21:00");

  const [refillDevice, setRefillDevice] = useState<KioskDevice | null>(null);
  const [refillCapacity, setRefillCapacity] = useState("300");
  const [freeSessionCount, setFreeSessionCount] = useState("1");
  const [freeSessionNote, setFreeSessionNote] = useState("");
  const [maintDraftById, setMaintDraftById] = useState<Record<string, string>>(
    {}
  );

  const [cameraDeviceId, setCameraDeviceId] = useState<string | null>(null);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [selectedCameraLabel, setSelectedCameraLabel] = useState("");

  const [printerDeviceId, setPrinterDeviceId] = useState<string | null>(null);
  const [printerEnabled, setPrinterEnabled] = useState(false);
  const [selectedPrinterName, setSelectedPrinterName] = useState("");
  const [printerOptionsDraft, setPrinterOptionsDraft] = useState<
    Record<string, Record<string, string>>
  >({});

  const [exportDeviceId, setExportDeviceId] = useState<string | null>(null);
  const [exportDraft, setExportDraft] = useState<DeviceExportSettings>(
    DEFAULT_EXPORT_SETTINGS
  );

  const cameraDevice = useMemo(
    () => devices.find((d) => d.id === cameraDeviceId) ?? null,
    [devices, cameraDeviceId]
  );
  const printerDevice = useMemo(
    () => devices.find((d) => d.id === printerDeviceId) ?? null,
    [devices, printerDeviceId]
  );

  // Serialized so routine heartbeats that don't change printer settings don't clobber the operator's draft
  const livePrinterSnapshot = JSON.stringify({
    settings: printerDevice?.hardware_config?.printerSettings ?? null,
    printerName: printerDevice?.printer_name ?? null,
  });

  // Keep the open printer modal in sync with what the kiosk reports; the latest change on either side wins
  useEffect(() => {
    if (!printerDeviceId) return;
    const { settings: ps, printerName } = JSON.parse(livePrinterSnapshot) as {
      settings: {
        enabled?: boolean;
        deviceName?: string;
        optionsByPrinter?: Record<string, Record<string, string>>;
      } | null;
      printerName: string | null;
    };
    setPrinterEnabled(Boolean(ps?.enabled));
    setSelectedPrinterName(ps?.deviceName || printerName || "");
    setPrinterOptionsDraft(
      ps?.optionsByPrinter ? { ...ps.optionsByPrinter } : {}
    );
  }, [printerDeviceId, livePrinterSnapshot]);
  const exportDevice = useMemo(
    () => devices.find((d) => d.id === exportDeviceId) ?? null,
    [devices, exportDeviceId]
  );

  const isTestingCameraModal = useMemo(() => {
    if (!cameraDeviceId) return false;
    return commands.some(
      (c) =>
        c.device_id === cameraDeviceId &&
        c.command_type === "test_camera" &&
        c.status === "pending"
    );
  }, [cameraDeviceId, commands]);

  useEffect(() => {
    if (!cameraDeviceId || !isTestingCameraModal) return;
    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    const poll = async () => {
      const [{ data: dev }, { data: cmds }] = await Promise.all([
        supabase
          .from("kiosk_devices")
          .select("*")
          .eq("id", cameraDeviceId)
          .maybeSingle(),
        supabase
          .from("device_commands")
          .select("*")
          .eq("device_id", cameraDeviceId)
          .eq("command_type", "test_camera")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);
      if (cancelled) return;
      if (dev) {
        const updated = dev as KioskDevice;
        setDevices((prev) =>
          prev.map((d) => (d.id === updated.id ? updated : d))
        );
      }
      if (Array.isArray(cmds)) {
        const fetched = cmds as DeviceCommand[];
        setCommands((prev) => {
          const map = new Map(prev.map((c) => [c.id, c]));
          for (const c of fetched) {
            map.set(c.id, c);
          }
          return Array.from(map.values())
            .sort(
              (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime()
            )
            .slice(0, 50);
        });
      }
    };

    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [cameraDeviceId, isTestingCameraModal]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!autoRefreshEnabled) return undefined;

    const tick = () => {
      if (document.hidden) return;
      void refreshDevices(undefined, { silent: true });
    };

    const timer = setInterval(tick, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // refreshDevices is recreated each render; the in-flight guard keeps polls safe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefreshEnabled, tenantId]);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`kiosk_devices:${tenantId}`)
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "device_commands",
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const added = payload.new as DeviceCommand;
            setCommands((prev) =>
              prev.some((c) => c.id === added.id)
                ? prev
                : [added, ...prev].slice(0, 50)
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as DeviceCommand;
            setCommands((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  const fleetCounts = useMemo(() => {
    let online = 0;
    let offline = 0;
    let maintenance = 0;
    let lowPaper = 0;
    for (const d of devices) {
      if (isDeviceOnline(d.last_seen_at, 120_000, nowMs)) online += 1;
      else offline += 1;
      if (d.maintenance_mode) maintenance += 1;
      if (isLowPaper(d)) lowPaper += 1;
    }
    return {
      all: devices.length,
      online,
      offline,
      maintenance,
      lowPaper,
    };
  }, [devices, nowMs]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((d) => {
      const online = isDeviceOnline(d.last_seen_at, 120_000, nowMs);
      if (fleetFilter === "online" && !online) return false;
      if (fleetFilter === "offline" && online) return false;
      if (fleetFilter === "maintenance" && !d.maintenance_mode) return false;
      if (fleetFilter === "low_paper" && !isLowPaper(d)) return false;
      if (q) {
        const matchName = d.device_name.toLowerCase().includes(q);
        const matchId = d.device_id.toLowerCase().includes(q);
        if (!matchName && !matchId) return false;
      }
      return true;
    });
  }, [devices, fleetFilter, searchQuery, nowMs]);

  const allInMaintenance =
    devices.length > 0 && devices.every((d) => d.maintenance_mode);

  async function patchDevice(
    deviceId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyId(deviceId);
    try {
      const res = await fetch(`/api/devices/${deviceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        device?: KioskDevice;
        error?: string;
      };
      if (!res.ok || !json.device) {
        throw new Error(json.error || "Gagal memperbarui perangkat");
      }
      setDevices((prev) =>
        prev.map((d) => (d.id === json.device!.id ? json.device! : d))
      );
      showToast(successMsg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan";
      showToast(msg, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFleetMaintenance(enable: boolean) {
    setFleetBusy(true);
    try {
      const targets = devices.filter((d) => d.maintenance_mode !== enable);
      const results = await Promise.all(
        targets.map(async (d) => {
          const res = await fetch(`/api/devices/${d.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ maintenanceMode: enable }),
          });
          const json = (await res.json().catch(() => ({}))) as {
            device?: KioskDevice;
            error?: string;
          };
          if (!res.ok || !json.device) {
            throw new Error(
              json.error || `Gagal memperbarui ${d.device_name}`
            );
          }
          return json.device;
        })
      );

      const updatedById = new Map(results.map((d) => [d.id, d]));
      setDevices((prev) => prev.map((d) => updatedById.get(d.id) ?? d));
      const fleetMsg = enable
        ? `${targets.length} perangkat masuk Mode Maintenance.`
        : `${targets.length} perangkat kembali aktif.`;
      showToast(fleetMsg, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memperbarui perangkat";
      showToast(msg, "error");
    } finally {
      setFleetBusy(false);
      setConfirmAction(null);
    }
  }

  async function sendCommand(
    device: KioskDevice,
    commandType: CommandType,
    payload?: Record<string, unknown>,
    password?: string
  ) {
    setBusyId(device.id);
    setBusyCommand(commandType);
    try {
      const res = await fetch(`/api/devices/${device.id}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commandType,
          ...(payload ? { payload } : {}),
          ...(password !== undefined ? { password } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        command?: DeviceCommand;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim perintah");
      }
      if (json.command) {
        const created = json.command;
        setCommands((prev) => {
          const next =
            commandType === "test_camera" ||
            commandType === "update_hardware_settings"
              ? prev.map((c) =>
                  c.device_id === device.id &&
                  c.command_type === commandType &&
                  c.status === "pending"
                    ? { ...c, status: "expired" as CommandStatus }
                    : c
                )
              : prev;
          return next.some((c) => c.id === created.id)
            ? next
            : [created, ...next].slice(0, 50);
        });
      }
      const cmdMsg = `Perintah ${formatCommandLabel(commandType, payload)} dikirim ke ${device.device_name}.`;
      showToast(cmdMsg, "success");
      setConfirmAction(null);
      setConfirmPassword("");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengirim perintah";
      showToast(msg, "error");
      if (commandType !== "force_logout") {
        setConfirmAction(null);
      }
    } finally {
      setBusyId(null);
      setBusyCommand(null);
    }
  }

  async function cancelCommand(cmd: DeviceCommand) {
    setBusyId(cmd.device_id);
    setBusyCommand("cancel");
    try {
      const res = await fetch(`/api/devices/commands/${cmd.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as {
        command?: DeviceCommand;
        alreadyResolved?: boolean;
        error?: string;
      };
      if (res.status === 404) {
        setCommands((prev) => prev.filter((c) => c.id !== cmd.id));
        showToast("Perintah sudah tidak aktif.", "info");
        return;
      }
      if (!res.ok || !json.command) {
        throw new Error(json.error || "Gagal membatalkan perintah");
      }
      setCommands((prev) =>
        prev.map((c) => (c.id === json.command!.id ? json.command! : c))
      );
      if (json.alreadyResolved) {
        showToast(
          json.command.status === "acknowledged"
            ? `Perintah ${formatCommandLabel(cmd.command_type, cmd.payload)} sudah diterima oleh kiosk.`
            : `Perintah ${formatCommandLabel(cmd.command_type, cmd.payload)} sudah kedaluwarsa.`,
          "info"
        );
      } else {
        showToast(
          `Perintah ${formatCommandLabel(cmd.command_type, cmd.payload)} dibatalkan.`,
          "success"
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal membatalkan perintah";
      showToast(msg, "error");
    } finally {
      setBusyId(null);
      setBusyCommand(null);
    }
  }

  async function unbindDevice(device: KioskDevice, password: string) {
    setBusyId(device.id);
    setBusyCommand("unbind");
    try {
      const res = await fetch(`/api/devices/${device.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal melepas perangkat");
      }
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
      const unbindMsg = `Perangkat ${device.device_name} berhasil di-unbind dan siap dipakai penyewa baru.`;
      showToast(unbindMsg, "success");
      setConfirmAction(null);
      setConfirmPassword("");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal melepas perangkat";
      showToast(msg, "error");
    } finally {
      setBusyId(null);
      setBusyCommand(null);
    }
  }

  async function refreshDevices(
    deviceId?: string,
    options?: { silent?: boolean }
  ) {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    const silent = Boolean(options?.silent);

    if (!silent) {
      if (deviceId) {
        setRefreshingDeviceId(deviceId);
      } else {
        setRefreshing(true);
      }
    }

    try {
      const params = deviceId
        ? `?id=${encodeURIComponent(deviceId)}`
        : "";
      const res = await fetch(`/api/devices${params}`, { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as {
        devices?: KioskDevice[];
        device?: KioskDevice;
        commands?: DeviceCommand[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat ulang perangkat");
      }

      if (deviceId && json.device) {
        setDevices((prev) => {
          const exists = prev.some((d) => d.id === json.device!.id);
          return exists
            ? prev.map((d) => (d.id === json.device!.id ? json.device! : d))
            : [json.device!, ...prev];
        });
        if (Array.isArray(json.commands)) {
          setCommands((prev) => {
            const others = prev.filter((c) => c.device_id !== deviceId);
            return [...json.commands!, ...others]
              .sort(
                (a, b) =>
                  new Date(b.created_at).getTime() -
                  new Date(a.created_at).getTime()
              )
              .slice(0, 50);
          });
        }
      } else {
        setDevices(json.devices ?? []);
        setCommands(json.commands ?? []);
      }
      const refreshedAt = Date.now();
      setNowMs(refreshedAt);
      setLastRefreshedAt(refreshedAt);
    } catch (err) {
      if (!silent) {
        const msg =
          err instanceof Error ? err.message : "Gagal memuat ulang perangkat";
        showToast(msg, "error");
      }
    } finally {
      refreshInFlightRef.current = false;
      if (!silent) {
        setRefreshing(false);
        setRefreshingDeviceId(null);
      }
    }
  }

  function isDeviceConsoleOpen(deviceId: string): boolean {
    return consoleOpenById[deviceId] ?? true;
  }

  function toggleDeviceConsole(deviceId: string) {
    setConsoleOpenById((prev) => ({
      ...prev,
      [deviceId]: !(prev[deviceId] ?? true),
    }));
  }

  async function copyDeviceId(device: KioskDevice) {
    try {
      await navigator.clipboard.writeText(device.device_id);
      setCopiedId(device.id);
      showToast("Device ID disalin ke clipboard.", "success");
      setTimeout(() => {
        setCopiedId((cur) => (cur === device.id ? null : cur));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  }

  const filterPills: Array<{
    key: FleetFilter;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "Semua", count: fleetCounts.all },
    { key: "online", label: "Online", count: fleetCounts.online },
    { key: "offline", label: "Offline", count: fleetCounts.offline },
    {
      key: "maintenance",
      label: "Maintenance",
      count: fleetCounts.maintenance,
    },
    { key: "low_paper", label: "Kertas Menipis", count: fleetCounts.lowPaper },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[12px] border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {devices.length > 0 ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-4 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari nama mesin atau Device ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 rounded-[12px] pl-11 text-base"
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Auto refresh akan menampilkan perangkat yang baru terdaftar.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={refreshing || refreshingDeviceId !== null}
              aria-busy={refreshing}
              onClick={() => refreshDevices()}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              {refreshing ? "Memuat..." : "Refresh Perangkat"}
            </Button>

            <label className="inline-flex h-12 items-center gap-2.5 rounded-[12px] border border-border bg-background px-3.5 text-sm font-semibold text-foreground">
              <HigSwitch
                id="devices-auto-refresh"
                checked={autoRefreshEnabled}
                onChange={setAutoRefreshEnabled}
                ariaLabel="Auto refresh perangkat"
              />
              <span>Auto refresh</span>
            </label>

            {devices.length > 1 && (
              <Button
                type="button"
                variant={allInMaintenance ? "default" : "outline"}
                disabled={fleetBusy}
                onClick={() =>
                  setConfirmAction({
                    type: "fleet_maintenance",
                    enable: !allInMaintenance,
                  })
                }
              >
                <Wrench className="h-4 w-4" />
                {allInMaintenance
                  ? "Aktifkan Semua Mesin"
                  : "Maintenance Semua"}
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {autoRefreshEnabled
            ? `Auto refresh setiap ${AUTO_REFRESH_MS / 1000} detik`
            : "Auto refresh nonaktif"}
          {lastRefreshedAt
            ? ` · terakhir ${formatWibTime(new Date(lastRefreshedAt).toISOString())} WIB`
            : ""}
        </p>

        {devices.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {filterPills.map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setFleetFilter(pill.key)}
                className={`touch-filter-pill tabular-nums ${
                  fleetFilter === pill.key ? "is-active" : ""
                }`}
              >
                {pill.label} ({pill.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {devices.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Belum Ada Perangkat Kiosk Terdaftar
            </CardTitle>
            <CardDescription>
              Perangkat akan muncul otomatis di halaman ini setelah operator
              login menggunakan akun tenant ini di aplikasi desktop{" "}
              <code className="text-xs">iBooth</code>.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : filteredDevices.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Tidak Ada Perangkat yang Cocok
            </CardTitle>
            <CardDescription>
              Ubah filter status atau kata kunci pencarian untuk melihat mesin
              kiosk lainnya.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredDevices.map((device) => {
            const online = isDeviceOnline(device.last_seen_at, 120_000, nowMs);
            const hasCapacity = device.paper_capacity > 0;
            const remainingPaper = hasCapacity
              ? Math.max(0, device.paper_capacity - device.print_count)
              : null;
            const paperPct =
              hasCapacity && remainingPaper !== null
                ? Math.min(
                    100,
                    Math.round((remainingPaper / device.paper_capacity) * 100)
                  )
                : 0;
            const paperColorClass =
              remainingPaper === 0
                ? "bg-destructive"
                : remainingPaper !== null && remainingPaper <= 15
                  ? "bg-[hsl(var(--warn-fg))]"
                  : "bg-[hsl(var(--ok-fg))]";

            const deviceCommands = commands.filter(
              (c) => c.device_id === device.id
            );
            const latestCommand = deviceCommands[0] ?? null;
            const pendingByType = new Map<CommandType, DeviceCommand>();
            for (const c of deviceCommands) {
              if (
                c.status === "pending" &&
                nowMs - new Date(c.created_at).getTime() < COMMAND_TTL_MS &&
                !pendingByType.has(c.command_type)
              ) {
                pendingByType.set(c.command_type, c);
              }
            }
            const pendingFreeCmd = pendingByType.get("grant_free_session");
            const pendingResetCmd = pendingByType.get("reset_to_idle");
            const pendingTestPrintCmd = pendingByType.get("test_print");
            const pendingReloadCmd = pendingByType.get("reload_ui");
            const pendingRestartCmd = pendingByType.get("restart_app");
            const pendingUnlockCmd = pendingByType.get("unlock_settings");
            const pendingLogoutCmd = pendingByType.get("force_logout");
            const sendingToDevice =
              busyId === device.id && busyCommand !== null;
            const sendingCommand =
              busyId === device.id ? busyCommand : null;
            const activePendingCmd =
              (latestCommand?.status === "pending" &&
              nowMs - new Date(latestCommand.created_at).getTime() <
                COMMAND_TTL_MS
                ? latestCommand
                : null) ??
              Array.from(pendingByType.values())[0] ??
              null;

            const daysLeft = device.license_expires_at
              ? Math.ceil(
                  (new Date(device.license_expires_at).getTime() - nowMs) /
                    86_400_000
                )
              : null;

            const camTone = hardwareTone(device.camera_status);
            const prnTone = hardwareTone(device.printer_status);

            const maintDraft =
              maintDraftById[device.id] ?? device.maintenance_message ?? "";
            const maintDirty =
              maintDraft !== (device.maintenance_message ?? "");
            const isFreeEvent = device.operation_mode === "free_event";
            const isOpenBySchedule = isWithinOperatingHours({
              enabled: device.operating_hours_enabled,
              openTime: device.open_time,
              closeTime: device.close_time,
              nowMs,
            });
            const consoleOpen = isDeviceConsoleOpen(device.id);
            const licenseExpired =
              device.license_status !== "active" ||
              (daysLeft !== null && daysLeft <= 0);
            const licenseLabel =
              device.license_status === "suspended"
                ? "Suspended"
                : licenseExpired
                  ? "Expired"
                  : daysLeft !== null && daysLeft <= 7
                    ? `Licensed · ${daysLeft} hr`
                    : "Licensed";
            const statusClass = licenseExpired
              ? "text-destructive"
              : !online
                ? "text-muted-foreground"
                : daysLeft !== null && daysLeft <= 7
                  ? "text-[hsl(var(--warn-fg))]"
                  : "text-[hsl(var(--ok-fg))]";

            return (
              <section key={device.id} className="hig-group">
                {/* Machine Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 ${
                    consoleOpen ? "border-b border-border" : ""
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="truncate text-xl font-extrabold tracking-tight text-foreground">
                        {device.device_name}
                      </h2>
                      <span className={`text-xs font-semibold ${statusClass}`}>
                        {online ? "Online" : "Offline"}, {licenseLabel}
                      </span>
                      {device.maintenance_mode && (
                        <span className="rounded-full bg-[hsl(var(--warn-bg))] px-3 py-1 text-xs font-semibold text-[hsl(var(--warn-fg))]">
                          Maintenance
                        </span>
                      )}
                      {isFreeEvent && (
                        <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-primary">
                          Mode Event (Gratis)
                        </span>
                      )}
                      {device.operating_hours_enabled && !isOpenBySchedule && (
                        <span className="rounded-full bg-[hsl(var(--warn-bg))] px-3 py-1 text-xs font-semibold text-[hsl(var(--warn-fg))]">
                          Tutup (Jadwal)
                        </span>
                      )}
                      {device.price_override_idr != null && (
                        <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold tabular-nums text-foreground">
                          Harga: {formatIdr(device.price_override_idr)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => copyDeviceId(device)}
                      aria-label={`Salin Device ID ${device.device_name}`}
                      className="inline-flex items-center gap-1.5 rounded-md text-xs font-mono text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="truncate">{device.device_id}</span>
                      {copiedId === device.id ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--ok-fg))]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                      )}
                    </button>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        refreshing ||
                        refreshingDeviceId === device.id ||
                        busyId === device.id
                      }
                      aria-busy={refreshingDeviceId === device.id}
                      onClick={() => refreshDevices(device.id)}
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${
                          refreshingDeviceId === device.id ? "animate-spin" : ""
                        }`}
                      />
                      {refreshingDeviceId === device.id
                        ? "Memuat..."
                        : "Refresh"}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyId === device.id}
                      onClick={() => {
                        setEditDevice(device);
                        setEditName(device.device_name);
                        setEditPaperCapacity(String(device.paper_capacity));
                        setEditMaintMsg(device.maintenance_message ?? "");
                        setEditPriceOverride(
                          device.price_override_idr != null
                            ? String(device.price_override_idr)
                            : ""
                        );
                        setEditReprintPriceOverride(
                          device.reprint_price_override_idr != null
                            ? String(device.reprint_price_override_idr)
                            : ""
                        );
                        setEditOperatingHoursEnabled(
                          Boolean(device.operating_hours_enabled)
                        );
                        setEditOpenTime(device.open_time || "09:00");
                        setEditCloseTime(device.close_time || "21:00");
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-expanded={consoleOpen}
                      aria-controls={`device-console-${device.id}`}
                      aria-label={
                        consoleOpen
                          ? `Tutup detail ${device.device_name}`
                          : `Buka detail ${device.device_name}`
                      }
                      onClick={() => toggleDeviceConsole(device.id)}
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          consoleOpen ? "" : "-rotate-90"
                        }`}
                      />
                    </Button>
                  </div>
                </div>

                {/* Two-column Touch Control Console */}
                {consoleOpen && (
                <div
                  id={`device-console-${device.id}`}
                  className="grid grid-cols-1 divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0"
                >
                  {/* Left: Hardware & Paper */}
                  <div className="p-4 sm:p-5">
                    <p className="text-sm font-bold text-foreground">
                      Hardware & Kertas
                    </p>
                      <div
                        id={`device-hardware-${device.id}`}
                        className="mt-3 space-y-3"
                      >
                        <div className="overflow-hidden rounded-[12px] border border-border">
                          <button
                            type="button"
                            onClick={() => {
                              const cfg = device.hardware_config;
                              setCameraDeviceId(device.id);
                              setSelectedCameraId(cfg?.cameraSettings?.deviceId ?? "");
                              setSelectedCameraLabel(cfg?.cameraSettings?.deviceLabel ?? "");
                            }}
                            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  camTone === "ok"
                                    ? "bg-[hsl(var(--ok-fg))]"
                                    : camTone === "err"
                                      ? "bg-destructive"
                                      : "bg-input"
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground">
                                  Kamera
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {device.hardware_config?.cameraSettings?.deviceLabel ||
                                    "Default sistem"}
                                </p>
                              </div>
                            </div>
                            <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold capitalize text-muted-foreground">
                              {device.camera_status}
                              <ChevronRight className="h-4 w-4" />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const cfg = device.hardware_config;
                              setPrinterDeviceId(device.id);
                              setPrinterEnabled(Boolean(cfg?.printerSettings?.enabled));
                              setSelectedPrinterName(
                                cfg?.printerSettings?.deviceName ||
                                  device.printer_name ||
                                  ""
                              );
                              setPrinterOptionsDraft(
                                cfg?.printerSettings?.optionsByPrinter
                                  ? { ...cfg.printerSettings.optionsByPrinter }
                                  : {}
                              );
                            }}
                            className="flex min-h-[52px] w-full items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  prnTone === "ok"
                                    ? "bg-[hsl(var(--ok-fg))]"
                                    : prnTone === "err"
                                      ? "bg-destructive"
                                      : "bg-input"
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground">
                                  Printer
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {device.hardware_config?.printerSettings?.deviceName ||
                                    device.printer_name ||
                                    "Belum dipilih"}
                                </p>
                              </div>
                            </div>
                            <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold capitalize text-muted-foreground">
                              {device.printer_status}
                              <ChevronRight className="h-4 w-4" />
                            </span>
                          </button>

                          {(() => {
                            const exp = {
                              ...DEFAULT_EXPORT_SETTINGS,
                              ...(device.hardware_config?.exportSettings ?? {}),
                            };
                            const summaryParts = [
                              exp.format.toUpperCase(),
                              `${exp.ppi} PPI`,
                              exp.colorMode === "cmyk" ? "CMYK" : "RGB",
                              ...(exp.includeBleed ? [`Bleed ${exp.bleed}mm`] : []),
                            ];
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setExportDeviceId(device.id);
                                  setExportDraft(exp);
                                }}
                                className="flex min-h-[52px] w-full items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                              >
                                <div className="min-w-0 pl-[18px]">
                                  <p className="text-sm font-semibold text-foreground">
                                    Ekspor
                                  </p>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {summaryParts.join(" · ")}
                                  </p>
                                </div>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                              </button>
                            );
                          })()}
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              Kertas
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                              {remainingPaper !== null
                                ? `Sisa ~${remainingPaper} / ${device.paper_capacity}`
                                : `${device.print_count} tercetak`}
                            </span>
                          </div>

                          {hasCapacity && (
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                style={{ width: `${paperPct}%` }}
                                className={`h-full rounded-full transition-all ${paperColorClass}`}
                              />
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm text-muted-foreground">
                              Counter
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                aria-label={`Kurangi counter cetak ${device.device_name}`}
                                disabled={
                                  busyId === device.id || device.print_count <= 0
                                }
                                onClick={() =>
                                  patchDevice(
                                    device.id,
                                    { printCount: Math.max(0, device.print_count - 1) },
                                    `Counter ${device.device_name} dikurangi menjadi ${Math.max(0, device.print_count - 1)}.`
                                  )
                                }
                                className="touch-stepper-btn"
                              >
                                <Minus className="h-5 w-5" />
                              </button>

                              <span className="min-w-[36px] text-center text-base font-bold tabular-nums text-foreground">
                                {device.print_count}
                              </span>

                              <button
                                type="button"
                                aria-label={`Tambah counter cetak ${device.device_name}`}
                                disabled={busyId === device.id}
                                onClick={() =>
                                  patchDevice(
                                    device.id,
                                    { printCount: device.print_count + 1 },
                                    `Counter ${device.device_name} ditambah menjadi ${device.print_count + 1}.`
                                  )
                                }
                                className="touch-stepper-btn"
                              >
                                <Plus className="h-5 w-5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyId === device.id}
                              onClick={() => {
                                setRefillDevice(device);
                                setRefillCapacity(
                                  String(
                                    device.paper_capacity > 0
                                      ? device.paper_capacity
                                      : 300
                                  )
                                );
                              }}
                              className="touch-action-btn touch-action-secondary whitespace-nowrap"
                            >
                              <PackagePlus className="h-4 w-4" />
                              Isi Roll
                            </button>

                            <button
                              type="button"
                              disabled={
                                busyId === device.id || device.print_count === 0
                              }
                              onClick={() =>
                                patchDevice(
                                  device.id,
                                  { printCount: 0 },
                                  `Counter cetak ${device.device_name} di-reset ke 0.`
                                )
                              }
                              className="touch-action-btn touch-action-secondary whitespace-nowrap"
                            >
                              <RotateCcw className="h-4 w-4" />
                              Reset
                            </button>
                          </div>
                        </div>

                        {(device.app_version ||
                          device.os_platform ||
                          device.disk_free_mb != null ||
                          device.uptime_seconds != null) && (
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {[
                              device.app_version ? `v${device.app_version}` : null,
                              device.os_platform,
                              device.uptime_seconds != null
                                ? formatUptime(device.uptime_seconds)
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                            {device.disk_free_mb != null && (
                              <>
                                {(device.app_version ||
                                  device.os_platform ||
                                  device.uptime_seconds != null) &&
                                  " · "}
                                <span
                                  className={
                                    device.disk_free_mb < 1024
                                      ? "text-destructive"
                                      : undefined
                                  }
                                >
                                  {formatDiskMb(device.disk_free_mb)}
                                </span>
                              </>
                            )}
                          </p>
                        )}
                      </div>
                  </div>

                  {/* Right: Tactile Remote Controls */}
                  <div className="flex flex-col p-4 sm:p-5">
                    <p className="text-sm font-bold text-foreground">
                      Kontrol Jarak Jauh
                    </p>
                      <div
                        id={`device-controls-${device.id}`}
                        className="mt-3 flex flex-1 flex-col gap-3"
                      >
                    <div className="space-y-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isFreeEvent}
                        aria-label="Mode Event (Gratis)"
                        disabled={busyId === device.id}
                        onClick={() =>
                          patchDevice(
                            device.id,
                            {
                              operationMode: isFreeEvent
                                ? "paid"
                                : "free_event",
                            },
                            !isFreeEvent
                              ? `${device.device_name} masuk Mode Event (Gratis tanpa QRIS).`
                              : `${device.device_name} kembali ke Mode Berbayar (QRIS).`
                          )
                        }
                        className="touch-toggle-row min-h-[52px] py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
                          <p className="truncate text-sm font-semibold text-foreground">
                            Mode Event
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`touch-switch ${isFreeEvent ? "on" : ""}`}
                        >
                          <span className="touch-switch-knob" />
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={device.maintenance_mode}
                        aria-label="Mode Maintenance"
                        disabled={busyId === device.id}
                        onClick={() =>
                          patchDevice(
                            device.id,
                            { maintenanceMode: !device.maintenance_mode },
                            !device.maintenance_mode
                              ? `${device.device_name} masuk Mode Maintenance.`
                              : `${device.device_name} kembali aktif.`
                          )
                        }
                        className="touch-toggle-row min-h-[52px] py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Wrench className="h-4 w-4 shrink-0 text-primary" />
                          <p className="truncate text-sm font-semibold text-foreground">
                            Maintenance
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className={`touch-switch ${
                            device.maintenance_mode ? "on" : ""
                          }`}
                        >
                          <span className="touch-switch-knob" />
                        </span>
                      </button>

                      {(device.maintenance_mode ||
                        Boolean(device.maintenance_message)) && (
                        <div className="flex items-center gap-2.5">
                          <Input
                            aria-label={`Pesan maintenance ${device.device_name}`}
                            placeholder="Pesan di layar kiosk..."
                            value={maintDraft}
                            onChange={(e) =>
                              setMaintDraftById((prev) => ({
                                ...prev,
                                [device.id]: e.target.value,
                              }))
                            }
                            className="h-12 flex-1 rounded-[12px] text-base"
                          />
                          {maintDirty && (
                            <Button
                              type="button"
                              disabled={busyId === device.id}
                              onClick={() =>
                                patchDevice(
                                  device.id,
                                  {
                                    maintenanceMessage:
                                      maintDraft.trim() || null,
                                  },
                                  `Pesan maintenance ${device.device_name} diperbarui.`
                                )
                              }
                              className="shrink-0"
                            >
                              Simpan
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={
                          busyId === device.id || Boolean(pendingFreeCmd)
                        }
                        onClick={() => {
                          setFreeSessionCount("1");
                          setFreeSessionNote("");
                          setConfirmAction({
                            type: "grant_free_session",
                            device,
                          });
                        }}
                        className="touch-action-btn touch-action-hero"
                        aria-busy={
                          sendingCommand === "grant_free_session" ||
                          Boolean(pendingFreeCmd)
                        }
                      >
                        <CommandBusyIcon
                          spinning={
                            sendingCommand === "grant_free_session" ||
                            Boolean(pendingFreeCmd)
                          }
                          idle={<Gift className="h-5 w-5" />}
                        />
                        {sendingCommand === "grant_free_session"
                          ? "Mengirim..."
                          : pendingFreeCmd
                            ? "Menunggu Kiosk..."
                            : "Sesi Gratis"}
                      </button>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingResetCmd)
                          }
                          onClick={() =>
                            setConfirmAction({ type: "reset_to_idle", device })
                          }
                          className="touch-action-btn touch-action-secondary"
                          aria-busy={
                            sendingCommand === "reset_to_idle" ||
                            Boolean(pendingResetCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "reset_to_idle" ||
                              Boolean(pendingResetCmd)
                            }
                            idle={<Home className="h-4 w-4" />}
                          />
                          {sendingCommand === "reset_to_idle"
                            ? "Mengirim..."
                            : pendingResetCmd
                              ? "Menunggu..."
                              : "Reset Layar"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingTestPrintCmd)
                          }
                          onClick={() =>
                            setConfirmAction({ type: "test_print", device })
                          }
                          className="touch-action-btn touch-action-secondary"
                          aria-busy={
                            sendingCommand === "test_print" ||
                            Boolean(pendingTestPrintCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "test_print" ||
                              Boolean(pendingTestPrintCmd)
                            }
                            idle={<Printer className="h-4 w-4" />}
                          />
                          {sendingCommand === "test_print"
                            ? "Mengirim..."
                            : pendingTestPrintCmd
                              ? "Menunggu..."
                              : "Test Print"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingReloadCmd)
                          }
                          onClick={() =>
                            setConfirmAction({ type: "reload_ui", device })
                          }
                          className="touch-action-btn touch-action-secondary"
                          aria-busy={
                            sendingCommand === "reload_ui" ||
                            Boolean(pendingReloadCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "reload_ui" ||
                              Boolean(pendingReloadCmd)
                            }
                            idle={<RefreshCw className="h-4 w-4" />}
                          />
                          {sendingCommand === "reload_ui"
                            ? "Mengirim..."
                            : pendingReloadCmd
                              ? "Menunggu..."
                              : "Reload UI"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingRestartCmd)
                          }
                          onClick={() =>
                            setConfirmAction({ type: "restart_app", device })
                          }
                          className="touch-action-btn touch-action-secondary"
                          aria-busy={
                            sendingCommand === "restart_app" ||
                            Boolean(pendingRestartCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "restart_app" ||
                              Boolean(pendingRestartCmd)
                            }
                            idle={<Power className="h-4 w-4" />}
                          />
                          {sendingCommand === "restart_app"
                            ? "Mengirim..."
                            : pendingRestartCmd
                              ? "Menunggu..."
                              : "Restart App"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingUnlockCmd)
                          }
                          onClick={() =>
                            setConfirmAction({
                              type: "unlock_settings",
                              device,
                            })
                          }
                          className="touch-action-btn touch-action-secondary col-span-2"
                          aria-busy={
                            sendingCommand === "unlock_settings" ||
                            Boolean(pendingUnlockCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "unlock_settings" ||
                              Boolean(pendingUnlockCmd)
                            }
                            idle={<KeyRound className="h-4 w-4" />}
                          />
                          {sendingCommand === "unlock_settings"
                            ? "Mengirim..."
                            : pendingUnlockCmd
                              ? "Menunggu..."
                              : "Unlock Setelan (5 Menit)"}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={
                            busyId === device.id || Boolean(pendingLogoutCmd)
                          }
                          onClick={() =>
                            setConfirmAction({ type: "force_logout", device })
                          }
                          className="touch-action-btn touch-action-secondary"
                          aria-busy={
                            sendingCommand === "force_logout" ||
                            Boolean(pendingLogoutCmd)
                          }
                        >
                          <CommandBusyIcon
                            spinning={
                              sendingCommand === "force_logout" ||
                              Boolean(pendingLogoutCmd)
                            }
                            idle={<LogOut className="h-4 w-4" />}
                          />
                          {sendingCommand === "force_logout"
                            ? "Mengirim..."
                            : pendingLogoutCmd
                              ? "Menunggu..."
                              : "Force Logout"}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === device.id}
                          onClick={() =>
                            setConfirmAction({ type: "unbind", device })
                          }
                          className="touch-action-btn touch-action-danger"
                          aria-busy={sendingCommand === "unbind"}
                        >
                          <CommandBusyIcon
                            spinning={sendingCommand === "unbind"}
                            idle={<Trash2 className="h-4 w-4" />}
                          />
                          {sendingCommand === "unbind" ? "Melepas..." : "Unbind"}
                        </button>
                      </div>
                    </div>
                    </div>
                  </div>
                </div>
                )}

                {/* Machine Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/50 px-4 py-3 text-xs text-muted-foreground sm:px-5">
                  <span
                    title={formatWibFull(device.last_seen_at)}
                    className="tabular-nums"
                  >
                    Terakhir aktif:{" "}
                    <strong className="font-semibold text-foreground">
                      {formatRelativeLastSeen(device.last_seen_at, nowMs)}
                    </strong>
                    {device.last_seen_at &&
                      ` · ${formatWibTime(device.last_seen_at)} WIB`}
                    {device.operating_hours_enabled &&
                      device.open_time &&
                      device.close_time && (
                        <span className="ml-2 inline-flex items-center gap-1 text-muted-foreground">
                          · <Clock className="h-3 w-3" /> {device.open_time}–
                          {device.close_time} WIB
                        </span>
                      )}
                  </span>

                  {(sendingToDevice || latestCommand) && (
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          sendingToDevice || latestCommand?.status === "pending"
                            ? "inline-flex items-center gap-1.5 font-semibold text-[hsl(var(--warn-fg))]"
                            : latestCommand?.status === "acknowledged"
                              ? "font-semibold text-[hsl(var(--ok-fg))]"
                              : "text-muted-foreground"
                        }
                      >
                        {(sendingToDevice ||
                          latestCommand?.status === "pending") && (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        )}
                        {sendingToDevice
                          ? busyCommand === "cancel"
                            ? "Membatalkan perintah..."
                            : busyCommand === "unbind"
                              ? "Melepas perangkat..."
                              : `Mengirim ${formatCommandLabel(
                                  busyCommand as CommandType
                                )} ke kiosk...`
                          : latestCommand?.status === "pending"
                            ? `Perintah ${formatCommandLabel(latestCommand.command_type, latestCommand.payload)} menunggu kiosk...`
                            : latestCommand?.status === "acknowledged"
                              ? `Perintah ${formatCommandLabel(latestCommand.command_type, latestCommand.payload)} diterima (${formatWibTime(latestCommand.acknowledged_at ?? latestCommand.created_at)} WIB)`
                              : latestCommand
                                ? `Perintah ${formatCommandLabel(latestCommand.command_type, latestCommand.payload)} kedaluwarsa`
                                : null}
                      </span>
                      {activePendingCmd && !sendingToDevice && (
                        <button
                          type="button"
                          disabled={busyId === device.id}
                          onClick={() => cancelCommand(activePendingCmd)}
                          className="touch-target inline-flex h-12 items-center gap-1.5 rounded-[12px] px-4 text-sm font-semibold text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="h-4 w-4" />
                          Batalkan
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && busyCommand === null) {
            setConfirmAction(null);
            setConfirmPassword("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === "grant_free_session"
                ? "Kirim Sesi Gratis?"
                : confirmAction?.type === "reset_to_idle"
                  ? "Reset Layar Kiosk ke Awal?"
                  : confirmAction?.type === "test_print"
                    ? "Kirim Test Print?"
                    : confirmAction?.type === "reload_ui"
                      ? "Reload Tampilan Kiosk?"
                      : confirmAction?.type === "restart_app"
                        ? "Restart Aplikasi iBooth?"
                        : confirmAction?.type === "unlock_settings"
                          ? "Buka Setelan Kiosk Sementara?"
                          : confirmAction?.type === "force_logout"
                          ? "Force Logout Perangkat?"
                          : confirmAction?.type === "unbind"
                            ? "Lepas Perangkat (Unbind)?"
                            : confirmAction?.enable
                              ? "Aktifkan Maintenance Semua Mesin?"
                              : "Matikan Maintenance Semua Mesin?"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === "grant_free_session" &&
                `Mesin ${confirmAction.device.device_name} akan menerima kredit sesi foto gratis tanpa pembayaran.`}
              {confirmAction?.type === "reset_to_idle" &&
                `Sesi aktif di ${confirmAction.device.device_name} akan dibatalkan dan layar dikembalikan ke tampilan awal.`}
              {confirmAction?.type === "test_print" &&
                `Mesin ${confirmAction.device.device_name} akan mencetak 1 lembar uji kalibrasi printer.`}
              {confirmAction?.type === "reload_ui" &&
                `Tampilan UI di ${confirmAction.device.device_name} akan dimuat ulang tanpa cache (berguna jika kamera/layar macet).`}
              {confirmAction?.type === "restart_app" &&
                `Aplikasi desktop iBooth di ${confirmAction.device.device_name} akan ditutup dan dibuka ulang otomatis.`}
              {confirmAction?.type === "unlock_settings" &&
                `Teknisi di mesin ${confirmAction.device.device_name} akan bisa membuka menu Setelan tanpa PIN selama 5 menit.`}
              {confirmAction?.type === "force_logout" &&
                `Sesi akun tenant di mesin ${confirmAction.device.device_name} akan dipaksa keluar.`}
              {confirmAction?.type === "unbind" &&
                `Perangkat ${confirmAction.device.device_name} akan dilepas dari tenant ini agar bisa didaftarkan ke penyewa baru. Riwayat transaksi tetap aman tersimpan.`}
              {confirmAction?.type === "fleet_maintenance" &&
                (confirmAction.enable
                  ? "Seluruh perangkat kiosk di tenant ini akan dikunci ke Mode Maintenance."
                  : "Seluruh perangkat kiosk di tenant ini akan kembali aktif menerima sesi.")}
            </DialogDescription>
          </DialogHeader>

          {confirmAction?.type === "grant_free_session" && (
            <div className="space-y-4 py-1">
              <div className="space-y-2">
                <Label htmlFor="freeSessionCount">Jumlah Sesi</Label>
                <div className="grid grid-cols-3 gap-2">
                  {FREE_SESSION_PRESETS.map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={
                        freeSessionCount === String(preset)
                          ? "default"
                          : "outline"
                      }
                      onClick={() => setFreeSessionCount(String(preset))}
                    >
                      {preset} Sesi
                    </Button>
                  ))}
                </div>
                <Input
                  id="freeSessionCount"
                  type="number"
                  min={1}
                  max={10}
                  className="h-12 rounded-[12px] text-base"
                  value={freeSessionCount}
                  onChange={(e) => setFreeSessionCount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="freeSessionNote">Catatan / Alasan (opsional)</Label>
                <Input
                  id="freeSessionNote"
                  maxLength={140}
                  className="h-12 rounded-[12px] text-base"
                  placeholder="Contoh: Kompensasi kertas macet / tamu VIP"
                  value={freeSessionNote}
                  onChange={(e) => setFreeSessionNote(e.target.value)}
                />
              </div>
            </div>
          )}

          {(confirmAction?.type === "force_logout" ||
            confirmAction?.type === "unbind") && (
            <div className="space-y-1.5 py-1">
              <Label htmlFor="confirmAccountPassword">
                Password Akun Dashboard
              </Label>
              <Input
                id="confirmAccountPassword"
                type="password"
                autoComplete="current-password"
                autoFocus
                className="h-12 rounded-[12px] text-base"
                placeholder="Masukkan password akun Anda"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && confirmPassword.trim() && busyId === null) {
                    e.preventDefault();
                    if (confirmAction.type === "unbind") {
                      unbindDevice(confirmAction.device, confirmPassword);
                    } else {
                      sendCommand(
                        confirmAction.device,
                        "force_logout",
                        undefined,
                        confirmPassword
                      );
                    }
                  }
                }}
              />
              <p className="text-xs text-muted-foreground">
                Diperlukan untuk mengonfirmasi tindakan sensitif ini.
              </p>
            </div>
          )}

          <DialogFooter className="gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busyCommand !== null}
              onClick={() => {
                setConfirmAction(null);
                setConfirmPassword("");
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={
                confirmAction?.type === "unbind" ||
                confirmAction?.type === "force_logout"
                  ? "destructive"
                  : "default"
              }
              disabled={
                busyId !== null ||
                fleetBusy ||
                ((confirmAction?.type === "force_logout" ||
                  confirmAction?.type === "unbind") &&
                  !confirmPassword.trim())
              }
              onClick={() => {
                if (!confirmAction) return;
                if (confirmAction.type === "unbind") {
                  unbindDevice(confirmAction.device, confirmPassword);
                } else if (confirmAction.type === "fleet_maintenance") {
                  toggleFleetMaintenance(confirmAction.enable);
                } else if (confirmAction.type === "grant_free_session") {
                  const count = Math.min(
                    10,
                    Math.max(1, Math.round(Number(freeSessionCount) || 1))
                  );
                  sendCommand(confirmAction.device, "grant_free_session", {
                    count,
                    ...(freeSessionNote.trim()
                      ? { note: freeSessionNote.trim() }
                      : {}),
                  });
                } else if (confirmAction.type === "unlock_settings") {
                  sendCommand(confirmAction.device, "unlock_settings", {
                    minutes: 5,
                  });
                } else if (confirmAction.type === "force_logout") {
                  sendCommand(
                    confirmAction.device,
                    "force_logout",
                    undefined,
                    confirmPassword
                  );
                } else {
                  sendCommand(confirmAction.device, confirmAction.type);
                }
              }}
            >
              {busyCommand !== null || fleetBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {busyCommand === "unbind"
                    ? "Melepas..."
                    : fleetBusy
                      ? "Menerapkan..."
                      : "Mengirim ke kiosk..."}
                </>
              ) : (
                "Ya, Lanjutkan"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refill Paper Roll Dialog */}
      <Dialog
        open={Boolean(refillDevice)}
        onOpenChange={(open) => {
          if (!open) setRefillDevice(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Isi Roll Kertas Baru</DialogTitle>
            <DialogDescription>
              Atur kapasitas roll kertas baru untuk{" "}
              <strong>{refillDevice?.device_name}</strong> dan reset counter
              cetak ke 0.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!refillDevice) return;
              const cap = Math.max(0, Number(refillCapacity) || 0);
              await patchDevice(
                refillDevice.id,
                { paperCapacity: cap, printCount: 0 },
                `Roll kertas ${refillDevice.device_name} diisi (${cap} lembar) dan counter di-reset.`
              );
              setRefillDevice(null);
            }}
          >
            <div className="grid grid-cols-3 gap-2.5">
              {PAPER_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant={
                    refillCapacity === String(preset) ? "default" : "outline"
                  }
                  onClick={() => setRefillCapacity(String(preset))}
                >
                  {preset} Lbr
                </Button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="refillCapacity">Kapasitas Roll (lembar)</Label>
              <Input
                id="refillCapacity"
                type="number"
                min={1}
                required
                className="h-12 rounded-[12px] text-base"
                value={refillCapacity}
                onChange={(e) => setRefillCapacity(e.target.value)}
              />
            </div>

            <DialogFooter className="gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefillDevice(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busyId !== null}>
                Isi & Reset Counter
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Device Dialog */}
      <Dialog
        open={Boolean(editDevice)}
        onOpenChange={(open) => {
          if (!open) setEditDevice(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Perangkat</DialogTitle>
            <DialogDescription>
              Atur nama mesin, kapasitas roll kertas, dan pesan layar
              maintenance.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editDevice) return;
              await patchDevice(
                editDevice.id,
                {
                  deviceName: editName,
                  paperCapacity: Number(editPaperCapacity) || 0,
                  maintenanceMessage: editMaintMsg || null,
                  priceOverrideIdr: editPriceOverride.trim()
                    ? Number(editPriceOverride)
                    : null,
                  reprintPriceOverrideIdr: editReprintPriceOverride.trim()
                    ? Number(editReprintPriceOverride)
                    : null,
                  operatingHoursEnabled: editOperatingHoursEnabled,
                  openTime: editOperatingHoursEnabled ? editOpenTime : null,
                  closeTime: editOperatingHoursEnabled ? editCloseTime : null,
                },
                `Pengaturan ${editName} berhasil disimpan.`
              );
              setEditDevice(null);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="editName">Nama Perangkat</Label>
              <Input
                id="editName"
                className="h-12 rounded-[12px] text-base"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editPaper">Kapasitas Kertas (lembar)</Label>
              <Input
                id="editPaper"
                type="number"
                min={0}
                className="h-12 rounded-[12px] text-base"
                value={editPaperCapacity}
                onChange={(e) => setEditPaperCapacity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editMaintMsg">Pesan Maintenance</Label>
              <Input
                id="editMaintMsg"
                className="h-12 rounded-[12px] text-base"
                placeholder="Mesin sedang isi ulang kertas, mohon tunggu..."
                value={editMaintMsg}
                onChange={(e) => setEditMaintMsg(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="editPriceOverride">
                  Harga Sesi Khusus (IDR)
                </Label>
                <Input
                  id="editPriceOverride"
                  type="number"
                  min={1000}
                  step={500}
                  className="h-12 rounded-[12px] text-base"
                  placeholder="Ikut harga tenant"
                  value={editPriceOverride}
                  onChange={(e) => setEditPriceOverride(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="editReprintPriceOverride">
                  Harga Cetak Ulang Khusus
                </Label>
                <Input
                  id="editReprintPriceOverride"
                  type="number"
                  min={1000}
                  step={500}
                  className="h-12 rounded-[12px] text-base"
                  placeholder="Ikut default"
                  value={editReprintPriceOverride}
                  onChange={(e) => setEditReprintPriceOverride(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                role="switch"
                aria-checked={editOperatingHoursEnabled}
                onClick={() => setEditOperatingHoursEnabled((v) => !v)}
                className="touch-toggle-row"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground">
                      Jadwal Operasional Otomatis (WIB)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Kunci kiosk otomatis di luar jam buka
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`touch-switch ${
                    editOperatingHoursEnabled ? "on" : ""
                  }`}
                >
                  <span className="touch-switch-knob" />
                </span>
              </button>

              {editOperatingHoursEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="editOpenTime">Jam Buka (WIB)</Label>
                    <Input
                      id="editOpenTime"
                      type="time"
                      required
                      className="h-12 rounded-[12px] text-base"
                      value={editOpenTime}
                      onChange={(e) => setEditOpenTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="editCloseTime">Jam Tutup (WIB)</Label>
                    <Input
                      id="editCloseTime"
                      type="time"
                      required
                      className="h-12 rounded-[12px] text-base"
                      value={editCloseTime}
                      onChange={(e) => setEditCloseTime(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
            <DialogFooter className="gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditDevice(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busyId !== null}>
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Camera (Webcam) Selection Modal */}
      <Dialog
        open={Boolean(cameraDevice)}
        onOpenChange={(open) => !open && setCameraDeviceId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pengaturan Kamera (Webcam)</DialogTitle>
            <DialogDescription>
              Pilih kamera default untuk{" "}
              <span className="font-semibold text-foreground">
                {cameraDevice?.device_name}
              </span>
              . Perubahan akan langsung diterapkan ke kiosk.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cameraDevice) return;
              const target = cameraDevice;
              await sendCommand(target, "update_hardware_settings", {
                cameraSettings: {
                  deviceId: selectedCameraId,
                  deviceLabel: selectedCameraLabel,
                },
              });
              setCameraDeviceId(null);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="remoteCameraSelect">Perangkat Kamera</Label>
              <div className="relative">
                <select
                  id="remoteCameraSelect"
                  value={selectedCameraId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const matched = cameraDevice?.hardware_config?.cameras?.find(
                      (c) => c.deviceId === nextId
                    );
                    setSelectedCameraId(nextId);
                    setSelectedCameraLabel(matched?.label ?? "");
                  }}
                  className="h-12 w-full cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Default Sistem</option>
                  {selectedCameraId &&
                    !cameraDevice?.hardware_config?.cameras?.some(
                      (c) => c.deviceId === selectedCameraId
                    ) && (
                      <option value={selectedCameraId}>
                        {selectedCameraLabel || "Kamera Tersimpan"} (Tidak terdeteksi)
                      </option>
                    )}
                  {(cameraDevice?.hardware_config?.cameras ?? []).map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              {(!cameraDevice?.hardware_config?.cameras ||
                cameraDevice.hardware_config.cameras.length === 0) && (
                <p className="text-xs text-muted-foreground">
                  Daftar webcam belum tersedia. Pastikan aplikasi kiosk sedang aktif dan terhubung agar heartbeat mengirim daftar kamera.
                </p>
              )}
            </div>

            {(() => {
              const testRes = cameraDevice?.hardware_config?.cameraTest;
              const pendingCameraTest = commands.find(
                (c) =>
                  c.device_id === cameraDevice?.id &&
                  c.command_type === "test_camera" &&
                  c.status === "pending"
              );
              const isTestingCam = Boolean(pendingCameraTest);
              const resultReady =
                Boolean(testRes) &&
                (!isTestingCam || testRes?.commandId === pendingCameraTest?.id);
              if (!isTestingCam && !testRes) return null;

              return (
                <div className="space-y-2.5 rounded-[12px] border border-border bg-secondary/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                      Hasil Tes Kamera
                    </span>
                    {testRes?.testedAt && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatWibTime(testRes.testedAt)}
                      </span>
                    )}
                  </div>

                  {isTestingCam && !resultReady ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Mengambil snapshot dari kamera kiosk...
                    </p>
                  ) : testRes?.ok ? (
                    <div className="space-y-2">
                      {testRes.snapshotDataUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={testRes.snapshotDataUrl}
                          alt="Snapshot tes kamera kiosk"
                          className="max-h-48 w-full rounded-[10px] border border-border bg-black/80 object-contain"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {testRes.deviceLabel || "Kamera Aktif"}
                        </span>
                        {testRes.width && testRes.height && (
                          <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                            {testRes.width}×{testRes.height}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-destructive">
                      {testRes?.error || "Tes kamera gagal."}
                    </p>
                  )}
                </div>
              );
            })()}

            <DialogFooter className="gap-2.5 sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={busyId !== null}
                aria-busy={busyCommand === "test_camera"}
                onClick={async () => {
                  if (!cameraDevice) return;
                  await sendCommand(
                    cameraDevice,
                    "test_camera",
                    selectedCameraId ? { deviceId: selectedCameraId } : undefined
                  );
                }}
              >
                <CommandBusyIcon
                  spinning={busyCommand === "test_camera"}
                  idle={<Camera className="h-4 w-4" />}
                />
                {busyCommand === "test_camera" ? "Mengirim..." : "Tes Kamera"}
              </Button>
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCameraDeviceId(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={busyId !== null}
                  aria-busy={busyCommand === "update_hardware_settings"}
                >
                  {busyCommand === "update_hardware_settings" ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Mengirim ke kiosk...
                    </>
                  ) : (
                    "Terapkan ke Kiosk"
                  )}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printer & Driver Options Modal */}
      <Dialog
        open={Boolean(printerDevice)}
        onOpenChange={(open) => !open && setPrinterDeviceId(null)}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pengaturan Printer &amp; Opsi Driver</DialogTitle>
            <DialogDescription>
              Atur auto-print dan opsi driver printer untuk{" "}
              <span className="font-semibold text-foreground">
                {printerDevice?.device_name}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!printerDevice) return;
              const target = printerDevice;
              await sendCommand(target, "update_hardware_settings", {
                printerSettings: {
                  enabled: printerEnabled,
                  deviceName: selectedPrinterName,
                  optionsByPrinter: printerOptionsDraft,
                },
              });
              setPrinterDeviceId(null);
            }}
          >
            <button
              type="button"
              role="switch"
              aria-checked={printerEnabled}
              onClick={() => setPrinterEnabled((v) => !v)}
              className="touch-toggle-row"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Printer className="h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    Aktifkan Auto-Print (Silent)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Cetak langsung tanpa dialog printer OS
                  </p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`touch-switch ${printerEnabled ? "on" : ""}`}
              >
                <span className="touch-switch-knob" />
              </span>
            </button>

            <div className="space-y-2">
              <Label htmlFor="remotePrinterSelect">Pilih Printer</Label>
              <div className="relative">
                <select
                  id="remotePrinterSelect"
                  value={selectedPrinterName}
                  onChange={(e) => setSelectedPrinterName(e.target.value)}
                  className="h-12 w-full cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">-- Pilih Printer --</option>
                  {selectedPrinterName &&
                    !printerDevice?.hardware_config?.printers?.some(
                      (p) => p.name === selectedPrinterName
                    ) && (
                      <option value={selectedPrinterName}>
                        {selectedPrinterName} (Tidak terdeteksi)
                      </option>
                    )}
                  {(printerDevice?.hardware_config?.printers ?? []).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} {p.isDefault ? "(Default)" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              {(!printerDevice?.hardware_config?.printers ||
                printerDevice.hardware_config.printers.length === 0) && (
                <p className="text-xs text-muted-foreground">
                  Daftar printer belum tersedia dari kiosk. Pastikan aplikasi desktop kiosk aktif dan mengirim heartbeat.
                </p>
              )}
            </div>

            {selectedPrinterName && (
              <div className="space-y-3 rounded-[12px] border border-border bg-secondary/40 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                    Opsi Driver Printer
                  </span>
                  {Object.keys(printerOptionsDraft[selectedPrinterName] || {}).length >
                    0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrinterOptionsDraft((prev) => {
                          const next = { ...prev };
                          delete next[selectedPrinterName];
                          return next;
                        });
                      }}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Reset ke Default
                    </button>
                  )}
                </div>

                {(() => {
                  const driverOpts =
                    printerDevice?.hardware_config?.printerOptionsByName?.[
                      selectedPrinterName
                    ] ?? [];

                  if (driverOpts.length === 0) {
                    return (
                      <p className="text-xs text-muted-foreground">
                        Tidak ada opsi driver tambahan yang dilaporkan untuk printer ini.
                      </p>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {driverOpts.map((opt) => {
                        const currentVal =
                          printerOptionsDraft[selectedPrinterName]?.[opt.key] || "";
                        const defaultChoice = opt.choices.find(
                          (c) => c.value === opt.defaultValue
                        );
                        const defaultLabel = defaultChoice
                          ? defaultChoice.label
                          : opt.defaultValue;

                        return (
                          <div key={opt.key} className="space-y-1">
                            <Label
                              htmlFor={`remote-printer-opt-${opt.key}`}
                              className="text-xs"
                            >
                              {opt.label}
                            </Label>
                            <div className="relative">
                              <select
                                id={`remote-printer-opt-${opt.key}`}
                                value={currentVal}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPrinterOptionsDraft((prev) => {
                                    const forPrinter = {
                                      ...(prev[selectedPrinterName] || {}),
                                    };
                                    if (val) {
                                      forPrinter[opt.key] = val;
                                    } else {
                                      delete forPrinter[opt.key];
                                    }
                                    return {
                                      ...prev,
                                      [selectedPrinterName]: forPrinter,
                                    };
                                  });
                                }}
                                className="h-10 w-full cursor-pointer appearance-none truncate rounded-[10px] border border-input bg-background pl-3 pr-8 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <option value="">
                                  {defaultLabel
                                    ? `Default (${defaultLabel})`
                                    : "Default Printer"}
                                </option>
                                {opt.choices.map((c) => (
                                  <option key={c.value} value={c.value}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                aria-hidden="true"
                                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            <DialogFooter className="gap-2.5 sm:justify-between">
              {selectedPrinterName ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyId !== null}
                  aria-busy={busyCommand === "test_print"}
                  onClick={async () => {
                    if (!printerDevice) return;
                    await sendCommand(printerDevice, "test_print");
                  }}
                >
                  <CommandBusyIcon
                    spinning={busyCommand === "test_print"}
                    idle={<Printer className="h-4 w-4" />}
                  />
                  {busyCommand === "test_print" ? "Mengirim..." : "Test Print"}
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPrinterDeviceId(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={busyId !== null}
                  aria-busy={busyCommand === "update_hardware_settings"}
                >
                  {busyCommand === "update_hardware_settings" ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Mengirim ke kiosk...
                    </>
                  ) : (
                    "Terapkan ke Kiosk"
                  )}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Setelan Ekspor Default Modal */}
      <Dialog
        open={Boolean(exportDevice)}
        onOpenChange={(open) => {
          if (!open) setExportDeviceId(null);
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-primary" />
              Setelan Ekspor Default
            </DialogTitle>
            <DialogDescription>
              Atur format, kualitas, mode warna, dan margin bleed default untuk{" "}
              <span className="font-semibold text-foreground">
                {exportDevice?.device_name}
              </span>
              . Perubahan akan langsung diterapkan ke kiosk.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!exportDevice) return;
              const target = exportDevice;
              await sendCommand(target, "update_hardware_settings", {
                exportSettings: exportDraft,
              });
              setExportDeviceId(null);
            }}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exportDefaultFormat">Format</Label>
                <div className="relative">
                  <select
                    id="exportDefaultFormat"
                    value={exportDraft.format}
                    onChange={(e) =>
                      setExportDraft((prev) => ({
                        ...prev,
                        format: e.target.value === "jpeg" ? "jpeg" : "png",
                      }))
                    }
                    className="h-11 w-full cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exportDefaultPpi">Quality (PPI)</Label>
                <div className="relative">
                  <select
                    id="exportDefaultPpi"
                    value={exportDraft.ppi}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setExportDraft((prev) => ({
                        ...prev,
                        ppi: val === 150 || val === 600 ? val : 300,
                      }));
                    }}
                    className="h-11 w-full cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value={150}>150 PPI</option>
                    <option value={300}>300 PPI</option>
                    <option value={600}>600 PPI</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exportDefaultColorMode">Color Mode</Label>
              <div className="relative">
                <select
                  id="exportDefaultColorMode"
                  value={exportDraft.colorMode}
                  onChange={(e) =>
                    setExportDraft((prev) => ({
                      ...prev,
                      colorMode: e.target.value === "cmyk" ? "cmyk" : "rgb",
                    }))
                  }
                  className="h-11 w-full cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="rgb">RGB (Digital)</option>
                  <option value="cmyk">CMYK (Print)</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={exportDraft.includeBleed}
              onClick={() =>
                setExportDraft((prev) => ({
                  ...prev,
                  includeBleed: !prev.includeBleed,
                }))
              }
              className="touch-toggle-row"
            >
              <div className="min-w-0 text-left">
                <p className="text-sm font-bold text-foreground">
                  Include Print Bleed by Default
                </p>
                <p className="text-xs text-muted-foreground">
                  Tambahkan margin bleed otomatis pada setiap sesi foto
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`touch-switch ${exportDraft.includeBleed ? "on" : ""}`}
              >
                <span className="touch-switch-knob" />
              </span>
            </button>

            {exportDraft.includeBleed && (
              <div className="grid grid-cols-1 gap-3.5 rounded-[12px] border border-border bg-secondary/40 p-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="exportDefaultBleedMm">Bleed (mm)</Label>
                  <Input
                    id="exportDefaultBleedMm"
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={exportDraft.bleed}
                    onChange={(e) =>
                      setExportDraft((prev) => ({
                        ...prev,
                        bleed: Math.min(25, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exportDefaultBleedColor">Warna Bleed</Label>
                  <div className="flex items-center gap-2">
                    <input
                      id="exportDefaultBleedColor"
                      type="color"
                      value={exportDraft.bleedColor}
                      onChange={(e) =>
                        setExportDraft((prev) => ({
                          ...prev,
                          bleedColor: e.target.value,
                        }))
                      }
                      className="h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border border-input bg-background p-1"
                    />
                    <Input
                      type="text"
                      value={exportDraft.bleedColor}
                      onChange={(e) =>
                        setExportDraft((prev) => ({
                          ...prev,
                          bleedColor: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2.5 sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => setExportDraft({ ...DEFAULT_EXPORT_SETTINGS })}
              >
                Reset ke Default
              </Button>
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExportDeviceId(null)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={busyId !== null}
                  aria-busy={busyCommand === "update_hardware_settings"}
                >
                  {busyCommand === "update_hardware_settings" ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Mengirim ke kiosk...
                    </>
                  ) : (
                    "Terapkan ke Kiosk"
                  )}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
