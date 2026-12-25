import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { checkRateLimit } from "@/lib/rateLimit";
import { evaluateVoucher, normalizeVoucherCode } from "@/lib/vouchers";
import type { Voucher } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
      code?: string;
      dryRun?: boolean;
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

    const rate = checkRateLimit(`voucher:redeem:${auth.device.id}`, 30, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Terlalu banyak percobaan kode voucher, coba lagi sebentar.",
          code: "RATE_LIMITED",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const code =
      typeof body.code === "string" ? normalizeVoucherCode(body.code) : "";
    if (!code) {
      return NextResponse.json(
        { error: "Masukkan kode voucher" },
        { status: 400 }
      );
    }

    const { data: voucher, error: vErr } = await auth.admin
      .from("vouchers")
      .select("*")
      .eq("tenant_id", auth.tenant.id)
      .eq("code", code)
      .maybeSingle<Voucher>();

    if (vErr) {
      return NextResponse.json({ error: vErr.message }, { status: 500 });
    }
    if (!voucher) {
      return NextResponse.json(
        { error: "Kode voucher tidak ditemukan" },
        { status: 404 }
      );
    }

    const baseAmountIdr =
      auth.device.price_override_idr ?? auth.tenant.default_price_idr;
    const evaluation = evaluateVoucher({
      voucher,
      baseAmountIdr,
      deviceUuid: auth.device.id,
    });

    if (!evaluation.ok) {
      return NextResponse.json({ error: evaluation.error }, { status: 400 });
    }

    const dryRun = Boolean(body.dryRun);
    if (!dryRun) {
      const { data: updated, error: updateErr } = await auth.admin
        .from("vouchers")
        .update({ used_count: voucher.used_count + 1 })
        .eq("id", voucher.id)
        .eq("used_count", voucher.used_count)
        .select("id")
        .maybeSingle();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }
      if (!updated) {
        return NextResponse.json(
          { error: "Voucher baru saja digunakan, silakan coba lagi" },
          { status: 409 }
        );
      }
    }

    return NextResponse.json({
      valid: true,
      redeemed: !dryRun,
      code: voucher.code,
      discountType: voucher.discount_type,
      discountValue: voucher.discount_value,
      baseAmountIdr,
      discountIdr: evaluation.discountIdr,
      finalAmountIdr: evaluation.finalAmountIdr,
      isFree: evaluation.isFree,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal memvalidasi voucher",
      },
      { status: 500 }
    );
  }
}
