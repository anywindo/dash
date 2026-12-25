export const HHMM_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function parseTimeToMinutes(value: string | null | undefined): number | null {
  if (!value || !HHMM_REGEX.test(value)) return null;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function getWibMinutesSinceMidnight(nowMs: number): number {
  const wibDate = new Date(nowMs + 7 * 3600 * 1000);
  return wibDate.getUTCHours() * 60 + wibDate.getUTCMinutes();
}

export function isWithinOperatingHours(params: {
  enabled?: boolean;
  openTime?: string | null;
  closeTime?: string | null;
  nowMs?: number;
}): boolean {
  if (!params.enabled) return true;
  const openMin = parseTimeToMinutes(params.openTime);
  const closeMin = parseTimeToMinutes(params.closeTime);
  if (openMin === null || closeMin === null || openMin === closeMin) {
    return true;
  }

  const nowMin = getWibMinutesSinceMidnight(params.nowMs ?? Date.now());
  if (openMin < closeMin) {
    return nowMin >= openMin && nowMin < closeMin;
  }
  return nowMin >= openMin || nowMin < closeMin;
}

export function resolveEffectiveMaintenance(params: {
  maintenanceMode: boolean;
  maintenanceMessage?: string | null;
  operatingHoursEnabled?: boolean;
  openTime?: string | null;
  closeTime?: string | null;
  nowMs?: number;
}): {
  effectiveMaintenanceMode: boolean;
  effectiveMaintenanceMessage: string | null;
  closedBySchedule: boolean;
} {
  if (params.maintenanceMode) {
    return {
      effectiveMaintenanceMode: true,
      effectiveMaintenanceMessage: params.maintenanceMessage ?? null,
      closedBySchedule: false,
    };
  }

  const withinHours = isWithinOperatingHours({
    enabled: params.operatingHoursEnabled,
    openTime: params.openTime,
    closeTime: params.closeTime,
    nowMs: params.nowMs,
  });

  if (!withinHours) {
    return {
      effectiveMaintenanceMode: true,
      effectiveMaintenanceMessage:
        params.maintenanceMessage ||
        `Mesin sedang tutup di luar jam operasional (${params.openTime}–${params.closeTime} WIB)`,
      closedBySchedule: true,
    };
  }

  return {
    effectiveMaintenanceMode: false,
    effectiveMaintenanceMessage: params.maintenanceMessage ?? null,
    closedBySchedule: false,
  };
}
