import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptServerKey } from "@/lib/crypto";
import {
  testMidtransConnection,
  validateMidtransServerKey,
} from "@/lib/midtrans";
import type { PaymentEnvironment, TenantPaymentConfig } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (ctx.role !== "owner") {
      return NextResponse.json(
        { error: "Hanya owner yang dapat menguji konfigurasi pembayaran Midtrans" },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      environment?: PaymentEnvironment;
      serverKey?: string;
    };

    const environment: PaymentEnvironment =
      body.environment === "production" ? "production" : "sandbox";
    const rawServerKey =
      typeof body.serverKey === "string" ? body.serverKey.trim() : "";

    let serverKeyToTest = rawServerKey;

    if (serverKeyToTest) {
      const validationErr = validateMidtransServerKey(
        serverKeyToTest,
        environment
      );
      if (validationErr) {
        return NextResponse.json({ error: validationErr }, { status: 400 });
      }
    } else {
      const admin = createSupabaseAdminClient();
      const { data: existing } = await admin
        .from("tenant_payment_configs")
        .select("environment, server_key_encrypted, server_key_iv")
        .eq("tenant_id", ctx.tenant.id)
        .maybeSingle<
          Pick<
            TenantPaymentConfig,
            "environment" | "server_key_encrypted" | "server_key_iv"
          >
        >();

      if (!existing) {
        return NextResponse.json(
          { error: "Masukkan Server Key Midtrans terlebih dahulu" },
          { status: 400 }
        );
      }

      if (existing.environment !== environment) {
        return NextResponse.json(
          {
            error:
              "Environment berbeda dengan key tersimpan. Masukkan Server Key baru untuk menguji environment ini.",
          },
          { status: 400 }
        );
      }

      serverKeyToTest = decryptServerKey(
        existing.server_key_encrypted,
        existing.server_key_iv
      );
    }

    const result = await testMidtransConnection({
      serverKey: serverKeyToTest,
      environment,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal menguji koneksi Midtrans",
      },
      { status: 500 }
    );
  }
}
