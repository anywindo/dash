import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function isDeviceOnline(
  lastSeenAt: string | null,
  thresholdMs = 120_000,
  nowMs = Date.now()
): boolean {
  if (!lastSeenAt) return false;
  const diff = nowMs - new Date(lastSeenAt).getTime();
  return Number.isFinite(diff) && diff >= -30_000 && diff <= thresholdMs;
}
