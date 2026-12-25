import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { checkSharedRateLimit } from "@/lib/rateLimit";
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

    const [deviceRate, tenantRate] = await Promise.all([
      checkSharedRateLimit(`voucher:device:${auth.device.id}`, 10, 60_000),
      checkSharedRateLimit(`voucher:tenant:${auth.tenant.id}`, 60, 60_000),
    ]);
    const rate = !deviceRate.allowed ? deviceRate : tenantRate;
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

    const { count: pendingWithVoucher, error: pendingErr } = await auth.admin
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("voucher_id", voucher.id)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());
    if (pendingErr) {
      return NextResponse.json({ error: pendingErr.message }, { status: 500 });
    }
    if (voucher.used_count + (pendingWithVoucher ?? 0) >= voucher.max_uses) {
      return NextResponse.json(
        {
          error:
            "Kuota voucher sedang dipakai transaksi lain yang belum selesai, coba lagi sebentar.",
          code: "VOUCHER_RESERVED",
        },
        { status: 409 }
      );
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
