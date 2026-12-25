import type { TransactionType } from "@/types/database";

export type PricingResolution =
  | { ok: true; amountIdr: number }
  | { ok: false; error: string };

export function resolveQrisChargeAmount(params: {
  transactionType: TransactionType;
  defaultPriceIdr: number;
  tenantReprintPriceIdr?: number | null;
  requestedAmountIdr?: unknown;
}): PricingResolution {
  if (params.transactionType === "session") {
    return { ok: true, amountIdr: params.defaultPriceIdr };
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
