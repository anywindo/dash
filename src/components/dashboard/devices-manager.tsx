"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isDeviceOnline } from "@/lib/utils";
import type { CommandType, DeviceCommand, KioskDevice } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HigSettingsRow, HigSettingsSection, HigSwitch } from "@/components/ui/hig-settings";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Camera,
  Gift,
  LogOut,
  Pencil,
  Printer,
  RotateCcw,
  Trash2,
  Wrench,
} from "lucide-react";

type ConfirmAction =
  | { type: "grant_free_session"; device: KioskDevice }
  | { type: "force_logout"; device: KioskDevice }
  | { type: "unbind"; device: KioskDevice }
  | null;

const COMMAND_TTL_MS = 10 * 60 * 1000;

function formatCommandLabel(commandType: CommandType): string {
  return commandType === "grant_free_session" ? "1 Sesi Gratis" : "Force Logout";
}

function formatWibTime(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [editDevice, setEditDevice] = useState<KioskDevice | null>(null);
  const [editName, setEditName] = useState("");
  const [editPaperCapacity, setEditPaperCapacity] = useState("0");
  const [editMaintMsg, setEditMaintMsg] = useState("");

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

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

  async function patchDevice(
    deviceId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyId(deviceId);
    setFeedback(null);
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
      setFeedback({ type: "ok", text: successMsg });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Terjadi kesalahan",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function sendCommand(device: KioskDevice, commandType: CommandType) {
    setBusyId(device.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/devices/${device.id}/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commandType }),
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
        setCommands((prev) =>
          prev.some((c) => c.id === created.id)
            ? prev
            : [created, ...prev].slice(0, 50)
        );
      }
      setFeedback({
        type: "ok",
        text:
          commandType === "grant_free_session"
            ? `1 sesi gratis dikirim ke ${device.device_name}.`
            : `Perintah force logout dikirim ke ${device.device_name}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim perintah",
      });
    } finally {
      setBusyId(null);
      setConfirmAction(null);
    }
  }

  async function unbindDevice(device: KioskDevice) {
    setBusyId(device.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/devices/${device.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal melepas perangkat");
      }
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
      setFeedback({
        type: "ok",
        text: `Perangkat ${device.device_name} berhasil di-unbind dan siap dipakai penyewa baru.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal melepas perangkat",
      });
    } finally {
      setBusyId(null);
      setConfirmAction(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={
            feedback.type === "ok" ? "alert alert-ok" : "alert alert-error"
          }
        >
          {feedback.text}
        </div>
      )}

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
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {devices.map((device) => {
            const online = isDeviceOnline(device.last_seen_at, 120_000, nowMs);
            const remainingPaper =
              device.paper_capacity > 0
                ? Math.max(0, device.paper_capacity - device.print_count)
                : null;
            const deviceCommands = commands.filter(
              (c) => c.device_id === device.id
            );
            const latestCommand = deviceCommands[0] ?? null;
            const pendingFreeSession = deviceCommands.some(
              (c) =>
                c.command_type === "grant_free_session" &&
                c.status === "pending" &&
                nowMs - new Date(c.created_at).getTime() < COMMAND_TTL_MS
            );
            const pendingForceLogout = deviceCommands.some(
              (c) =>
                c.command_type === "force_logout" &&
                c.status === "pending" &&
                nowMs - new Date(c.created_at).getTime() < COMMAND_TTL_MS
            );

            return (
              <div key={device.id} className="hig-group flex flex-col">
                <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          online ? "bg-[hsl(var(--ok-fg))]" : "bg-input"
                        }`}
                      />
                      <h2 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                        {device.device_name}
                      </h2>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                      {device.device_id}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        device.license_status === "active"
                          ? "text-[hsl(var(--ok-fg))]"
                          : "text-destructive"
                      }`}
                    >
                      {device.license_status}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      disabled={busyId === device.id}
                      onClick={() => {
                        setEditDevice(device);
                        setEditName(device.device_name);
                        setEditPaperCapacity(String(device.paper_capacity));
                        setEditMaintMsg(device.maintenance_message ?? "");
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                </div>

                <div className="flex-1">
                  <HigSettingsRow label="Perangkat Keras">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <Camera className="h-3.5 w-3.5" />
                        Kamera:
                        <strong className="font-semibold capitalize text-foreground">
                          {device.camera_status}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <Printer className="h-3.5 w-3.5" />
                        Printer:
                        <strong className="font-semibold capitalize text-foreground">
                          {device.printer_status}
                        </strong>
                      </span>
                    </div>
                  </HigSettingsRow>

                  <HigSettingsRow
                    label="Estimasi Kertas"
                    description={
                      remainingPaper !== null ? (
                        <span className="tabular-nums">
                          Sisa ~{remainingPaper} / {device.paper_capacity} lbr
                        </span>
                      ) : (
                        <span className="tabular-nums">
                          {device.print_count} cetak (kapasitas belum diatur)
                        </span>
                      )
                    }
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      disabled={busyId === device.id}
                      onClick={() =>
                        patchDevice(
                          device.id,
                          { printCount: 0 },
                          `Counter cetak ${device.device_name} di-reset ke 0.`
                        )
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </Button>
                  </HigSettingsRow>

                  <HigSettingsRow
                    label="Masa Berlaku Lisensi"
                    description={
                      device.license_expires_at
                        ? new Date(device.license_expires_at).toLocaleDateString(
                            "id-ID",
                            {
                              timeZone: "Asia/Jakarta",
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            }
                          )
                        : "Tanpa batas waktu"
                    }
                  >
                    {device.license_expires_at && (() => {
                      const daysLeft = Math.ceil(
                        (new Date(device.license_expires_at).getTime() - nowMs) /
                          86_400_000
                      );
                      return (
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            daysLeft <= 0
                              ? "text-destructive"
                              : daysLeft <= 7
                                ? "text-[hsl(var(--warn-fg))]"
                                : "text-muted-foreground"
                          }`}
                        >
                          {daysLeft <= 0
                            ? "Kedaluwarsa"
                            : `${daysLeft} hari lagi`}
                        </span>
                      );
                    })()}
                  </HigSettingsRow>

                  <HigSettingsRow
                    icon={<Wrench className="h-4 w-4" />}
                    label="Mode Maintenance"
                    description="Kunci layar kiosk sementara"
                  >
                    <HigSwitch
                      checked={device.maintenance_mode}
                      disabled={busyId === device.id}
                      ariaLabel={`Mode Maintenance ${device.device_name}`}
                      onChange={(checked) =>
                        patchDevice(
                          device.id,
                          { maintenanceMode: checked },
                          checked
                            ? `${device.device_name} masuk Mode Maintenance.`
                            : `${device.device_name} kembali aktif.`
                        )
                      }
                    />
                  </HigSettingsRow>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/60 px-4 py-3">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={busyId === device.id || pendingFreeSession}
                    onClick={() =>
                      setConfirmAction({ type: "grant_free_session", device })
                    }
                  >
                    <Gift className="h-4 w-4" />
                    {pendingFreeSession ? "Menunggu Kiosk..." : "1 Sesi Gratis"}
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyId === device.id || pendingForceLogout}
                      onClick={() =>
                        setConfirmAction({ type: "force_logout", device })
                      }
                    >
                      <LogOut className="h-4 w-4" />
                      {pendingForceLogout ? "Menunggu..." : "Force Logout"}
                    </Button>
                    <Button
                      type="button"
                      variant="dangerOutline"
                      size="sm"
                      disabled={busyId === device.id}
                      onClick={() =>
                        setConfirmAction({ type: "unbind", device })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                      Unbind
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
                  <span>
                    Terakhir aktif:{" "}
                    {device.last_seen_at
                      ? new Date(device.last_seen_at).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })
                      : "Belum pernah heartbeat"}
                  </span>
                  {latestCommand && (
                    <span
                      className={
                        latestCommand.status === "acknowledged"
                          ? "font-semibold text-[hsl(var(--ok-fg))]"
                          : latestCommand.status === "pending"
                            ? "font-semibold text-[hsl(var(--warn-fg))]"
                            : "text-muted-foreground"
                      }
                    >
                      {latestCommand.status === "pending" &&
                        `Perintah ${formatCommandLabel(latestCommand.command_type)} menunggu kiosk...`}
                      {latestCommand.status === "acknowledged" &&
                        `Perintah ${formatCommandLabel(latestCommand.command_type)} diterima kiosk (${formatWibTime(latestCommand.acknowledged_at ?? latestCommand.created_at)} WIB)`}
                      {latestCommand.status === "expired" &&
                        `Perintah ${formatCommandLabel(latestCommand.command_type)} kedaluwarsa`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {commands.length > 0 && (
        <HigSettingsSection title="Riwayat Perintah Kiosk">
          {commands.slice(0, 20).map((cmd) => {
            const devName =
              devices.find((d) => d.id === cmd.device_id)?.device_name ??
              "Kiosk";
            return (
              <HigSettingsRow
                key={cmd.id}
                label={`${formatCommandLabel(cmd.command_type)} · ${devName}`}
                description={new Date(cmd.created_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              >
                <span
                  className={`text-xs font-semibold ${
                    cmd.status === "acknowledged"
                      ? "text-[hsl(var(--ok-fg))]"
                      : cmd.status === "pending"
                        ? "text-[hsl(var(--warn-fg))]"
                        : "text-muted-foreground"
                  }`}
                >
                  {cmd.status === "acknowledged"
                    ? `Diterima (${formatWibTime(cmd.acknowledged_at ?? cmd.created_at)} WIB)`
                    : cmd.status === "pending"
                      ? "Menunggu kiosk"
                      : "Kedaluwarsa"}
                </span>
              </HigSettingsRow>
            );
          })}
        </HigSettingsSection>
      )}

      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === "grant_free_session"
                ? "Kirim 1 Sesi Gratis?"
                : confirmAction?.type === "force_logout"
                  ? "Force Logout Perangkat?"
                  : "Lepas Perangkat (Unbind)?"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === "grant_free_session" &&
                `Mesin ${confirmAction.device.device_name} akan langsung membuka 1 sesi foto tanpa pembayaran.`}
              {confirmAction?.type === "force_logout" &&
                `Sesi akun tenant di mesin ${confirmAction.device.device_name} akan dipaksa keluar.`}
              {confirmAction?.type === "unbind" &&
                `Perangkat ${confirmAction.device.device_name} akan dilepas dari tenant ini agar bisa didaftarkan ke penyewa baru. Riwayat transaksi tetap aman tersimpan.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmAction(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={
                confirmAction?.type === "unbind" ? "destructive" : "default"
              }
              disabled={busyId !== null}
              onClick={() => {
                if (!confirmAction) return;
                if (confirmAction.type === "unbind") {
                  unbindDevice(confirmAction.device);
                } else {
                  sendCommand(confirmAction.device, confirmAction.type);
                }
              }}
            >
              Ya, Lanjutkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                value={editPaperCapacity}
                onChange={(e) => setEditPaperCapacity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editMaintMsg">Pesan Maintenance</Label>
              <Input
                id="editMaintMsg"
                placeholder="Mesin sedang isi ulang kertas, mohon tunggu..."
                value={editMaintMsg}
                onChange={(e) => setEditMaintMsg(e.target.value)}
              />
            </div>
            <DialogFooter>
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
    </div>
  );
}
