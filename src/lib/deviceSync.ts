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
