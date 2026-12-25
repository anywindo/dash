export const ALERT_COOLDOWN_MS = 15 * 60 * 1000;
export const LOW_DISK_THRESHOLD_MB = 1024;

const ERROR_STATUSES = new Set([
  "error",
  "offline",
  "disconnected",
  "missing",
]);

export function evaluateDeviceAlerts(params: {
  deviceName: string;
  cameraStatus: string;
  printerStatus: string;
  printCount: number;
  paperCapacity: number;
  diskFreeMb?: number | null;
  lowPaperThreshold?: number;
  lastAlertAt?: string | null;
  nowMs?: number;
}): string[] {
  const nowMs = params.nowMs ?? Date.now();
  if (params.lastAlertAt) {
    const lastMs = new Date(params.lastAlertAt).getTime();
    if (Number.isFinite(lastMs) && nowMs - lastMs < ALERT_COOLDOWN_MS) {
      return [];
    }
  }

  const alerts: string[] = [];
  const cam = params.cameraStatus.trim().toLowerCase();
  const prn = params.printerStatus.trim().toLowerCase();

  if (ERROR_STATUSES.has(cam)) {
    alerts.push(`Kamera bermasalah (${params.cameraStatus})`);
  }
  if (ERROR_STATUSES.has(prn)) {
    alerts.push(`Printer bermasalah (${params.printerStatus})`);
  }

  const threshold = Math.max(1, params.lowPaperThreshold ?? 15);
  if (params.paperCapacity > 0) {
    const remaining = Math.max(0, params.paperCapacity - params.printCount);
    if (remaining <= threshold) {
      alerts.push(
        `Kertas menipis (sisa ~${remaining} / ${params.paperCapacity} lembar)`
      );
    }
  }

  if (
    typeof params.diskFreeMb === "number" &&
    params.diskFreeMb < LOW_DISK_THRESHOLD_MB
  ) {
    alerts.push(`Penyimpanan hampir penuh (sisa ${params.diskFreeMb} MB)`);
  }

  return alerts;
}

export function buildAlertWebhookPayload(params: {
  webhookUrl: string;
  telegramChatId?: string | null;
  title: string;
  lines: string[];
  tenantName: string;
  deviceName?: string;
}): Record<string, unknown> {
  const header = params.deviceName
    ? `[${params.tenantName}] ${params.title} — ${params.deviceName}`
    : `[${params.tenantName}] ${params.title}`;
  const formattedText = [header, ...params.lines.map((l) => `• ${l}`)].join(
    "\n"
  );

  const lowerUrl = params.webhookUrl.toLowerCase();
  if (lowerUrl.includes("api.telegram.org/bot")) {
    return {
      chat_id: params.telegramChatId?.trim() || undefined,
      text: formattedText,
    };
  }

  if (
    lowerUrl.includes("discord.com/api/webhooks") ||
    lowerUrl.includes("discordapp.com/api/webhooks")
  ) {
    return {
      content: formattedText,
    };
  }

  return {
    text: formattedText,
    title: params.title,
    tenantName: params.tenantName,
    deviceName: params.deviceName,
    alerts: params.lines,
    timestamp: new Date().toISOString(),
  };
}

export async function sendAlertWebhook(params: {
  webhookUrl: string;
  telegramChatId?: string | null;
  title: string;
  lines: string[];
  tenantName: string;
  deviceName?: string;
}): Promise<{ ok: boolean; status: number; error?: string }> {
  try {
    // Lazy import keeps this module loadable by the plain-Node test runner
    const { validatePublicWebhookUrl } = await import("@/lib/safeWebhookUrl");
    const checked = await validatePublicWebhookUrl(params.webhookUrl);
    if (!checked.ok) {
      return { ok: false, status: 400, error: checked.error };
    }

    const body = buildAlertWebhookPayload(params);
    const response = await fetch(checked.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
      // A redirect could point at an internal address that skipped validation
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      return {
        ok: false,
        status: response.status,
        error: "Webhook mengalihkan (redirect) permintaan, gunakan URL tujuan akhir",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Webhook merespons dengan status ${response.status}`,
      };
    }

    return { ok: true, status: response.status };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error ? err.message : "Gagal mengirim notifikasi webhook",
    };
  }
}
