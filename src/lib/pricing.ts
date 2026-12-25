import type { TransactionType } from "@/types/database";

export type PricingResolution =
  | { ok: true; amountIdr: number }
  | { ok: false; error: string };

export function resolveQrisChargeAmount(params: {
  transactionType: TransactionType;
  defaultPriceIdr: number;
  tenantReprintPriceIdr?: number | null;
  devicePriceOverrideIdr?: number | null;
  deviceReprintPriceOverrideIdr?: number | null;
  requestedAmountIdr?: unknown;
}): PricingResolution {
  if (params.transactionType === "session") {
    if (
      typeof params.devicePriceOverrideIdr === "number" &&
      Number.isInteger(params.devicePriceOverrideIdr) &&
      params.devicePriceOverrideIdr >= 1000
    ) {
      return { ok: true, amountIdr: params.devicePriceOverrideIdr };
    }
    return { ok: true, amountIdr: params.defaultPriceIdr };
  }

  if (
    typeof params.deviceReprintPriceOverrideIdr === "number" &&
    Number.isInteger(params.deviceReprintPriceOverrideIdr) &&
    params.deviceReprintPriceOverrideIdr >= 1000
  ) {
    return { ok: true, amountIdr: params.deviceReprintPriceOverrideIdr };
  }

  if (
    typeof params.tenantReprintPriceIdr === "number" &&
    Number.isInteger(params.tenantReprintPriceIdr) &&
    params.tenantReprintPriceIdr >= 1000
  ) {
    return { ok: true, amountIdr: params.tenantReprintPriceIdr };
  }

  const requestedAmount = Number(params.requestedAmountIdr);
  if (
    !Number.isInteger(requestedAmount) ||
    requestedAmount < 1000 ||
    requestedAmount > 100_000_000
  ) {
    return { ok: false, error: "Nominal cetak ulang tidak valid" };
  }

  return { ok: true, amountIdr: requestedAmount };
}
