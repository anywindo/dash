import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeviceUsageEventType } from "@/types/database";

export interface UsageLogEntry {
  tenantId: string;
  deviceId: string;
  eventType: DeviceUsageEventType;
  summary: string;
  metadata?: Record<string, unknown>;
}

/**
 * Safely insert machine usage log entries without ever failing the caller request.
 */
export async function recordDeviceUsageLogs(
  entries: UsageLogEntry[]
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("device_usage_logs").insert(
      entries.map((entry) => ({
        tenant_id: entry.tenantId,
        device_id: entry.deviceId,
        event_type: entry.eventType,
        summary: entry.summary.slice(0, 240),
        metadata: entry.metadata ?? {},
      }))
    );
  } catch {
    // Non-fatal: logging should never break device heartbeats or API mutations.
  }
}

export async function recordDeviceUsageLog(
  entry: UsageLogEntry
): Promise<void> {
  return recordDeviceUsageLogs([entry]);
}
