import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Tenant } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function PATCH(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      merchantName?: string;
      defaultPriceIdr?: number;
      reprintPriceIdr?: number | null;
      qrisExpirySeconds?: number;
    };

    const merchantName =
      typeof body.merchantName === "string" ? body.merchantName.trim() : "";
    const defaultPriceIdr = Number(body.defaultPriceIdr);
    const qrisExpirySeconds =
      body.qrisExpirySeconds === undefined
        ? ctx.tenant.qris_expiry_seconds
        : Number(body.qrisExpirySeconds);

    let reprintPriceValue: number | null | undefined = undefined;
    if (body.reprintPriceIdr !== undefined) {
      if (
        body.reprintPriceIdr === null ||
        (body.reprintPriceIdr as unknown) === ""
      ) {
        reprintPriceValue = null;
      } else {
        const parsedReprint = Number(body.reprintPriceIdr);
        if (
          !Number.isInteger(parsedReprint) ||
          parsedReprint < 1000 ||
          parsedReprint > 100_000_000
        ) {
          return NextResponse.json(
            { error: "Harga cetak ulang minimal Rp 1.000 (bilangan bulat)" },
            { status: 400 }
          );
        }
        reprintPriceValue = parsedReprint;
      }
    }

    if (!merchantName || merchantName.length > 80) {
      return NextResponse.json(
        { error: "Nama merchant wajib diisi (maks 80 karakter)" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(defaultPriceIdr) || defaultPriceIdr < 1000) {
      return NextResponse.json(
        { error: "Harga per sesi minimal Rp 1.000 (bilangan bulat)" },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(qrisExpirySeconds) ||
      qrisExpirySeconds < 60 ||
      qrisExpirySeconds > 3600
    ) {
      return NextResponse.json(
        { error: "Batas waktu QRIS harus antara 60 hingga 3600 detik" },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      name: merchantName,
      merchant_name: merchantName,
      default_price_idr: defaultPriceIdr,
      qris_expiry_seconds: qrisExpirySeconds,
    };
    if (
      reprintPriceValue !== undefined &&
      (reprintPriceValue !== null || "reprint_price_idr" in ctx.tenant)
    ) {
      updatePayload.reprint_price_idr = reprintPriceValue;
    }

    const admin = createSupabaseAdminClient();
    const { data: tenant, error } = await admin
      .from("tenants")
      .update(updatePayload)
      .eq("id", ctx.tenant.id)
      .select("*")
      .single<Tenant>();

    if (error || !tenant) {
      return NextResponse.json(
        { error: error?.message || "Gagal memperbarui pengaturan tenant" },
        { status: 500 }
      );
    }

    return NextResponse.json({ tenant });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
