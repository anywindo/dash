import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { evaluateDeviceAlerts, sendAlertWebhook } from "@/lib/alerts";
import { resolveEffectiveMaintenance } from "@/lib/deviceSchedule";
import {
  getStaleCommandCutoffIso,
  resolveHeartbeatPaperCapacity,
  resolveHeartbeatPrintCount,
  wasEditedSinceLastHeartbeat,
} from "@/lib/deviceSync";
import { recordDeviceUsageLogs, type UsageLogEntry } from "@/lib/usageLog";
import { isDeviceOnline } from "@/lib/utils";
import type { DeviceCommand } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
      cameraStatus?: string;
      printerStatus?: string;
      printCount?: number;
      paperCapacity?: number;
      appVersion?: string;
      osPlatform?: string;
      diskFreeMb?: number;
      uptimeSeconds?: number;
      printerName?: string;
      hardwareConfig?: Record<string, unknown>;
    };

    const auth = await authenticateKioskDevice(
      request,
      body.deviceId,
      body.tenantId
    );
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const editedSinceLastHeartbeat = wasEditedSinceLastHeartbeat(
      auth.device.last_seen_at,
      auth.device.updated_at
    );

    const updates: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
    };

    if (typeof body.cameraStatus === "string" && body.cameraStatus.trim()) {
      updates.camera_status = body.cameraStatus.trim().slice(0, 40);
    }
    if (typeof body.printerStatus === "string" && body.printerStatus.trim()) {
      updates.printer_status = body.printerStatus.trim().slice(0, 40);
    }
    if (typeof body.appVersion === "string" && body.appVersion.trim()) {
      updates.app_version = body.appVersion.trim().slice(0, 32);
    }
    if (typeof body.osPlatform === "string" && body.osPlatform.trim()) {
      updates.os_platform = body.osPlatform.trim().slice(0, 48);
    }
    if (
      typeof body.diskFreeMb === "number" &&
      Number.isInteger(body.diskFreeMb) &&
      body.diskFreeMb >= 0
    ) {
      updates.disk_free_mb = body.diskFreeMb;
    }
    if (
      typeof body.uptimeSeconds === "number" &&
      Number.isInteger(body.uptimeSeconds) &&
      body.uptimeSeconds >= 0
    ) {
      updates.uptime_seconds = body.uptimeSeconds;
    }
    if (typeof body.printerName === "string" && body.printerName.trim()) {
      updates.printer_name = body.printerName.trim().slice(0, 80);
    }

    if (
      body.hardwareConfig &&
      typeof body.hardwareConfig === "object" &&
      !Array.isArray(body.hardwareConfig)
    ) {
      const serialized = JSON.stringify(body.hardwareConfig);
      if (serialized.length <= 1_024_000) {
        updates.hardware_config = body.hardwareConfig;
      } else {
        const trimmed = { ...body.hardwareConfig };
        delete trimmed.printerOptionsByName;
        if (
          trimmed.cameraTest &&
          typeof trimmed.cameraTest === "object" &&
          !Array.isArray(trimmed.cameraTest)
        ) {
          const { snapshotDataUrl: _snapshot, ...cameraTest } =
            trimmed.cameraTest as Record<string, unknown>;
          trimmed.cameraTest = cameraTest;
        }
        if (JSON.stringify(trimmed).length <= 1_024_000) {
          updates.hardware_config = trimmed;
        }
      }
    }

    const nextPrintCount = resolveHeartbeatPrintCount({
      currentPrintCount: auth.device.print_count,
      incomingPrintCount: body.printCount,
      editedSinceLastHeartbeat,
    });
    if (nextPrintCount !== undefined) {
      updates.print_count = nextPrintCount;
    }

    const nextPaperCapacity = resolveHeartbeatPaperCapacity({
      currentPaperCapacity: auth.device.paper_capacity,
      incomingPaperCapacity: body.paperCapacity,
      editedSinceLastHeartbeat,
    });
    if (nextPaperCapacity !== undefined) {
      updates.paper_capacity = nextPaperCapacity;
    }

    const effectivePrintCount = nextPrintCount ?? auth.device.print_count;
    const effectivePaperCapacity =
      nextPaperCapacity ?? auth.device.paper_capacity;

    let { error: updateErr } = await auth.admin
      .from("kiosk_devices")
      .update(updates)
      .eq("id", auth.device.id);

    if (
      updateErr &&
      updates.hardware_config !== undefined &&
      updateErr.message.includes("hardware_config")
    ) {
      const fallbackUpdates = { ...updates };
      delete fallbackUpdates.hardware_config;
      const retry = await auth.admin
        .from("kiosk_devices")
        .update(fallbackUpdates)
        .eq("id", auth.device.id);
      updateErr = retry.error;
    }

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message },
        { status: 500 }
      );
    }

    const effectiveCamera =
      (updates.camera_status as string | undefined) ??
      auth.device.camera_status;
    const effectivePrinter =
      (updates.printer_status as string | undefined) ??
      auth.device.printer_status;
    const effectiveDisk =
      (updates.disk_free_mb as number | undefined) ??
      auth.device.disk_free_mb ??
      null;
    const effectiveUptime =
      (updates.uptime_seconds as number | undefined) ??
      auth.device.uptime_seconds ??
      null;
    const paperRemaining =
      effectivePaperCapacity > 0
        ? Math.max(0, effectivePaperCapacity - effectivePrintCount)
        : null;

    const usageEntries: UsageLogEntry[] = [];
    const wasOnline = isDeviceOnline(auth.device.last_seen_at);
    if (!wasOnline) {
      usageEntries.push({
        tenantId: auth.tenant.id,
        deviceId: auth.device.id,
        eventType: "online",
        summary: `${auth.device.device_name} terhubung (online)`,
        metadata: {
          appVersion:
            (updates.app_version as string | undefined) ??
            auth.device.app_version ??
            null,
          osPlatform:
            (updates.os_platform as string | undefined) ??
            auth.device.os_platform ??
            null,
        },
      });
    }

    if (effectivePrintCount > auth.device.print_count) {
      const printDelta = effectivePrintCount - auth.device.print_count;
      usageEntries.push({
        tenantId: auth.tenant.id,
        deviceId: auth.device.id,
        eventType: "print",
        summary: `Mencetak ${printDelta} lembar (total counter: ${effectivePrintCount})`,
        metadata: {
          printDelta,
          printCount: effectivePrintCount,
          paperRemaining,
          printerName:
            (updates.printer_name as string | undefined) ??
            auth.device.printer_name ??
            null,
        },
      });
    }

    const badHwStatuses = new Set(["error", "offline", "missing"]);
    const camJustBroke =
      badHwStatuses.has(effectiveCamera) &&
      !badHwStatuses.has(auth.device.camera_status);
    const prnJustBroke =
      badHwStatuses.has(effectivePrinter) &&
      !badHwStatuses.has(auth.device.printer_status);
    const diskJustLow =
      effectiveDisk != null &&
      effectiveDisk < 1024 &&
      (auth.device.disk_free_mb == null || auth.device.disk_free_mb >= 1024);

    if (camJustBroke || prnJustBroke || diskJustLow) {
      const reasons: string[] = [];
      if (camJustBroke) reasons.push(`Kamera: ${effectiveCamera}`);
      if (prnJustBroke) reasons.push(`Printer: ${effectivePrinter}`);
      if (diskJustLow) reasons.push(`Disk tersisa ${effectiveDisk} MB`);
      usageEntries.push({
        tenantId: auth.tenant.id,
        deviceId: auth.device.id,
        eventType: "hardware_alert",
        summary: `Peringatan perangkat: ${reasons.join(", ")}`,
        metadata: {
          cameraStatus: effectiveCamera,
          printerStatus: effectivePrinter,
          diskFreeMb: effectiveDisk,
        },
      });
    }

    const snapshotCutoffIso = new Date(Date.now() - 15 * 60_000).toISOString();
    const { data: recentSnapshot } = await auth.admin
      .from("device_usage_logs")
      .select("id")
      .eq("device_id", auth.device.id)
      .eq("event_type", "heartbeat")
      .gte("created_at", snapshotCutoffIso)
      .limit(1)
      .maybeSingle();

    if (!recentSnapshot) {
      usageEntries.push({
        tenantId: auth.tenant.id,
        deviceId: auth.device.id,
        eventType: "heartbeat",
        summary: `Snapshot kondisi mesin (${effectivePrintCount} cetak${
          paperRemaining !== null ? `, sisa ~${paperRemaining} lbr` : ""
        })`,
        metadata: {
          printCount: effectivePrintCount,
          paperCapacity: effectivePaperCapacity,
          paperRemaining,
          diskFreeMb: effectiveDisk,
          uptimeSeconds: effectiveUptime,
          cameraStatus: effectiveCamera,
          printerStatus: effectivePrinter,
          operationMode: auth.device.operation_mode ?? "paid",
        },
      });
    }

    if (usageEntries.length > 0) {
      await recordDeviceUsageLogs(usageEntries);
    }

    if (auth.tenant.alerts_enabled && auth.tenant.alert_webhook_url) {

      const alerts = evaluateDeviceAlerts({
        deviceName: auth.device.device_name,
        cameraStatus: effectiveCamera,
        printerStatus: effectivePrinter,
        printCount: effectivePrintCount,
        paperCapacity: effectivePaperCapacity,
        diskFreeMb: effectiveDisk,
        lowPaperThreshold: auth.tenant.alert_low_paper_threshold,
        lastAlertAt: auth.device.last_alert_at,
      });

      if (alerts.length > 0) {
        const alertResult = await sendAlertWebhook({
          webhookUrl: auth.tenant.alert_webhook_url,
          telegramChatId: auth.tenant.alert_telegram_chat_id,
          title: "Peringatan Perangkat Kiosk",
          lines: alerts,
          tenantName: auth.tenant.merchant_name,
          deviceName: auth.device.device_name,
        });
        if (alertResult.ok) {
          await auth.admin
            .from("kiosk_devices")
            .update({ last_alert_at: new Date().toISOString() })
            .eq("id", auth.device.id);
        }
      }
    }

    const staleCutoffIso = getStaleCommandCutoffIso();
    await auth.admin
      .from("device_commands")
      .update({ status: "expired" })
      .eq("device_id", auth.device.id)
      .eq("status", "pending")
      .lt("created_at", staleCutoffIso);

    const { data: pendingCommands } = await auth.admin
      .from("device_commands")
      .select("id, command_type, status, payload, created_at")
      .eq("device_id", auth.device.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .returns<
        Pick<
          DeviceCommand,
          "id" | "command_type" | "status" | "payload" | "created_at"
        >[]
      >();

    const effectiveMaintenance = resolveEffectiveMaintenance({
      maintenanceMode: auth.device.maintenance_mode,
      maintenanceMessage: auth.device.maintenance_message,
      operatingHoursEnabled: auth.device.operating_hours_enabled,
      openTime: auth.device.open_time,
      closeTime: auth.device.close_time,
    });
    const effectivePriceIdr =
      auth.device.price_override_idr ?? auth.tenant.default_price_idr;
    const effectiveReprintPriceIdr =
      auth.device.reprint_price_override_idr ??
      auth.tenant.reprint_price_idr ??
      null;

    return NextResponse.json({
      kioskUuid: auth.device.id,
      deviceId: auth.device.device_id,
      licenseStatus: auth.device.license_status,
      licenseExpiresAt: auth.device.license_expires_at,
      maintenanceMode: effectiveMaintenance.effectiveMaintenanceMode,
      maintenanceMessage: effectiveMaintenance.effectiveMaintenanceMessage,
      closedBySchedule: effectiveMaintenance.closedBySchedule,
      maintenanceModeRaw: Boolean(auth.device.maintenance_mode),
      maintenanceMessageRaw: auth.device.maintenance_message ?? null,
      operatingHoursEnabled: Boolean(auth.device.operating_hours_enabled),
      openTime: auth.device.open_time ?? null,
      closeTime: auth.device.close_time ?? null,
      operationMode: auth.device.operation_mode ?? "paid",
      defaultPriceIdr: effectivePriceIdr,
      reprintPriceIdr: effectiveReprintPriceIdr,
      merchantName: auth.tenant.merchant_name,
      printCount: effectivePrintCount,
      paperCapacity: effectivePaperCapacity,
      pendingCommands: pendingCommands ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
