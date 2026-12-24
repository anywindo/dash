"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isDeviceOnline } from "@/lib/utils";
import type { CommandType, KioskDevice } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import { Switch } from "@/components/ui/switch";
import {
  Camera,
  Gift,
  LogOut,
  MonitorSmartphone,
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

export function DevicesManager({
  tenantId,
  initialDevices,
}: {
  tenantId: string;
  initialDevices: KioskDevice[];
}) {
  const [devices, setDevices] = useState<KioskDevice[]>(initialDevices);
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
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim perintah");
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
            feedback.type === "ok"
              ? "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
              : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          }
        >
          {feedback.text}
        </div>
      )}

      {devices.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MonitorSmartphone className="h-5 w-5" />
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
            const online = isDeviceOnline(device.last_seen_at);
            const remainingPaper =
              device.paper_capacity > 0
                ? Math.max(0, device.paper_capacity - device.print_count)
                : null;

            return (
              <Card key={device.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            online ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        />
                        <CardTitle className="truncate text-base">
                          {device.device_name}
                        </CardTitle>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                        {device.device_id}
                      </p>
                    </div>

                    <Badge
                      variant={
                        device.license_status === "active"
                          ? "success"
                          : "destructive"
                      }
                    >
                      Lisensi: {device.license_status}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-1.5 rounded-lg border bg-slate-50 px-2.5 py-2">
                      <Camera className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Kamera:</span>
                      <span className="font-semibold capitalize">
                        {device.camera_status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border bg-slate-50 px-2.5 py-2">
                      <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Printer:</span>
                      <span className="font-semibold capitalize">
                        {device.printer_status}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">
                        Estimasi Kertas:{" "}
                      </span>
                      <span className="font-semibold">
                        {remainingPaper !== null
                          ? `Sisa ~${remainingPaper} / ${device.paper_capacity} lbr`
                          : `${device.print_count} cetak (kapasitas belum diatur)`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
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
                  </div>

                  <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">Mode Maintenance</p>
                        <p className="text-xs text-muted-foreground">
                          Kunci layar kiosk sementara
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={device.maintenance_mode}
                      disabled={busyId === device.id}
                      onCheckedChange={(checked) =>
                        patchDevice(
                          device.id,
                          { maintenanceMode: checked },
                          checked
                            ? `${device.device_name} masuk Mode Maintenance.`
                            : `${device.device_name} kembali aktif.`
                        )
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      disabled={busyId === device.id}
                      onClick={() =>
                        setConfirmAction({ type: "grant_free_session", device })
                      }
                    >
                      <Gift className="h-4 w-4" />1 Sesi Gratis
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyId === device.id}
                      onClick={() => {
                        setEditDevice(device);
                        setEditName(device.device_name);
                        setEditPaperCapacity(String(device.paper_capacity));
                        setEditMaintMsg(device.maintenance_message ?? "");
                      }}
                    >
                      Edit Info
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyId === device.id}
                      onClick={() =>
                        setConfirmAction({ type: "force_logout", device })
                      }
                    >
                      <LogOut className="h-4 w-4" />
                      Force Logout
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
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

                  <p className="text-[11px] text-muted-foreground">
                    Terakhir aktif:{" "}
                    {device.last_seen_at
                      ? new Date(device.last_seen_at).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })
                      : "Belum pernah heartbeat"}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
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
                `Mesin ${confirmAction.device.device_name} akan langsung membuka 1 sesi foto tanpa pembayaran QRIS.`}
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
