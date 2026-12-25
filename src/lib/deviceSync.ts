export const COMMAND_TTL_MS = 10 * 60 * 1000;

export function wasEditedSinceLastHeartbeat(
  lastSeenAt: string | null,
  updatedAt: string
): boolean {
  if (!lastSeenAt) return false;
  const lastSeenMs = new Date(lastSeenAt).getTime();
  const updatedAtMs = new Date(updatedAt).getTime();
  return (
    Number.isFinite(lastSeenMs) &&
    Number.isFinite(updatedAtMs) &&
    lastSeenMs > 0 &&
    updatedAtMs - lastSeenMs > 1000
  );
}

export function resolveHeartbeatPrintCount(params: {
  currentPrintCount: number;
  incomingPrintCount: unknown;
  editedSinceLastHeartbeat: boolean;
}): number | undefined {
  if (
    typeof params.incomingPrintCount !== "number" ||
    !Number.isInteger(params.incomingPrintCount) ||
    params.incomingPrintCount < 0
  ) {
    return undefined;
  }

  if (
    params.editedSinceLastHeartbeat &&
    params.currentPrintCount === 0 &&
    params.incomingPrintCount > 0
  ) {
    return undefined;
  }

  return params.incomingPrintCount;
}

export function resolveHeartbeatPaperCapacity(params: {
  currentPaperCapacity: number;
  incomingPaperCapacity: unknown;
  editedSinceLastHeartbeat: boolean;
}): number | undefined {
  if (
    typeof params.incomingPaperCapacity !== "number" ||
    !Number.isInteger(params.incomingPaperCapacity) ||
    params.incomingPaperCapacity < 0
  ) {
    return undefined;
  }

  if (
    params.editedSinceLastHeartbeat &&
    params.currentPaperCapacity > 0 &&
    params.incomingPaperCapacity !== params.currentPaperCapacity
  ) {
    return undefined;
  }

  return params.incomingPaperCapacity;
}

export function getStaleCommandCutoffIso(
  nowMs = Date.now(),
  ttlMs = COMMAND_TTL_MS
): string {
  return new Date(nowMs - ttlMs).toISOString();
}

const HARDWARE_SETTING_KEYS = [
  "cameraSettings",
  "printerSettings",
  "exportSettings",
  "kioskOptions",
  "brandingOptions",
] as const;

/** Later slices replace earlier ones so a pending branding save survives a later printer/options save. */
export function mergeHardwareSettingsPayload(
  base: unknown,
  incoming: unknown
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  const baseObj =
    base && typeof base === "object" && !Array.isArray(base)
      ? (base as Record<string, unknown>)
      : {};
  const incomingObj =
    incoming && typeof incoming === "object" && !Array.isArray(incoming)
      ? (incoming as Record<string, unknown>)
      : {};

  for (const key of HARDWARE_SETTING_KEYS) {
    if (baseObj[key] !== undefined) merged[key] = baseObj[key];
    if (incomingObj[key] !== undefined) merged[key] = incomingObj[key];
  }
  return merged;
}
