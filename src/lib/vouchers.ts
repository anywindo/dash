import type { Voucher } from "@/types/database";

export type VoucherEvaluation =
  | {
      ok: true;
      discountIdr: number;
      finalAmountIdr: number;
      isFree: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function normalizeVoucherCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}

export function evaluateVoucher(params: {
  voucher: Pick<
    Voucher,
    | "code"
    | "discount_type"
    | "discount_value"
    | "max_uses"
    | "used_count"
    | "is_active"
    | "expires_at"
    | "device_id"
  >;
  baseAmountIdr: number;
  deviceUuid: string;
  nowMs?: number;
}): VoucherEvaluation {
  const { voucher, baseAmountIdr, deviceUuid } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (!voucher.is_active) {
    return { ok: false, error: "Kode voucher sedang tidak aktif" };
  }

  if (voucher.expires_at && new Date(voucher.expires_at).getTime() <= nowMs) {
    return { ok: false, error: "Kode voucher sudah kedaluwarsa" };
  }

  if (voucher.used_count >= voucher.max_uses) {
    return { ok: false, error: "Kuota pemakaian voucher sudah habis" };
  }

  if (voucher.device_id && voucher.device_id !== deviceUuid) {
    return { ok: false, error: "Voucher tidak berlaku untuk mesin ini" };
  }

  let finalAmountIdr = baseAmountIdr;
  if (voucher.discount_type === "free") {
    finalAmountIdr = 0;
  } else if (voucher.discount_type === "fixed") {
    finalAmountIdr = Math.max(0, baseAmountIdr - voucher.discount_value);
  } else if (voucher.discount_type === "percent") {
    const pct = Math.min(100, Math.max(0, voucher.discount_value));
    finalAmountIdr = Math.max(
      0,
      Math.round((baseAmountIdr * (100 - pct)) / 100)
    );
  }

  // Midtrans QRIS requires >= Rp 1.000; clamp smaller remainders to free
  if (finalAmountIdr > 0 && finalAmountIdr < 1000) {
    finalAmountIdr = 0;
  }

  return {
    ok: true,
    discountIdr: Math.max(0, baseAmountIdr - finalAmountIdr),
    finalAmountIdr,
    isFree: finalAmountIdr === 0,
  };
}
