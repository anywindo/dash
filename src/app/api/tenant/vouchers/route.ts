import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeVoucherCode } from "@/lib/vouchers";
import type { Voucher, VoucherDiscountType } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET() {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("vouchers")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .returns<Voucher[]>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ vouchers: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat voucher" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      code?: string;
      discountType?: VoucherDiscountType;
      discountValue?: number;
      maxUses?: number;
      deviceId?: string | null;
      expiresAt?: string | null;
    };

    const code =
      typeof body.code === "string" ? normalizeVoucherCode(body.code) : "";
    if (!/^[A-Z0-9_-]{6,32}$/.test(code)) {
      return NextResponse.json(
        {
          error:
            "Kode voucher harus 6–32 karakter (huruf, angka, '-' atau '_'). Gunakan kode acak agar sulit ditebak.",
        },
        { status: 400 }
      );
    }

    const discountType = body.discountType;
    if (
      discountType !== "free" &&
      discountType !== "fixed" &&
      discountType !== "percent"
    ) {
      return NextResponse.json(
        { error: "Jenis diskon voucher tidak valid" },
        { status: 400 }
      );
    }

    let discountValue = 0;
    if (discountType === "fixed") {
      discountValue = Number(body.discountValue);
      if (
        !Number.isInteger(discountValue) ||
        discountValue < 1000 ||
        discountValue > 100_000_000
      ) {
        return NextResponse.json(
          { error: "Nominal diskon minimal Rp 1.000 (bilangan bulat)" },
          { status: 400 }
        );
      }
    } else if (discountType === "percent") {
      discountValue = Number(body.discountValue);
      if (
        !Number.isInteger(discountValue) ||
        discountValue < 1 ||
        discountValue > 100
      ) {
        return NextResponse.json(
          { error: "Persentase diskon harus antara 1 hingga 100%" },
          { status: 400 }
        );
      }
    }

    const maxUses = Number(body.maxUses ?? 1);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100_000) {
      return NextResponse.json(
        { error: "Kuota pemakaian minimal 1" },
        { status: 400 }
      );
    }

    let expiresAtIso: string | null = null;
    if (typeof body.expiresAt === "string" && body.expiresAt.trim()) {
      const parsed = new Date(body.expiresAt.trim());
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: "Tanggal kedaluwarsa tidak valid" },
          { status: 400 }
        );
      }
      expiresAtIso = parsed.toISOString();
    }

    const admin = createSupabaseAdminClient();
    const cleanDeviceId =
      typeof body.deviceId === "string" && body.deviceId.trim()
        ? body.deviceId.trim()
        : null;

    if (cleanDeviceId) {
      const { data: dev } = await admin
        .from("kiosk_devices")
        .select("id")
        .eq("id", cleanDeviceId)
        .eq("tenant_id", ctx.tenant.id)
        .maybeSingle();
      if (!dev) {
        return NextResponse.json(
          { error: "Perangkat target tidak ditemukan" },
          { status: 404 }
        );
      }
    }

    const { data: voucher, error } = await admin
      .from("vouchers")
      .insert({
        tenant_id: ctx.tenant.id,
        device_id: cleanDeviceId,
        code,
        discount_type: discountType,
        discount_value: discountValue,
        max_uses: maxUses,
        used_count: 0,
        is_active: true,
        expires_at: expiresAtIso,
        created_by: ctx.user.id,
      })
      .select("*")
      .single<Voucher>();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: `Kode voucher ${code} sudah ada di tenant ini` },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ voucher }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat voucher" },
      { status: 500 }
    );
  }
}
