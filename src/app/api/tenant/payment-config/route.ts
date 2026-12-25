import { NextResponse } from "next/server";
import { getDashboardContext, verifyAccountPassword } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptServerKey, encryptServerKey } from "@/lib/crypto";
import { validateMidtransServerKey } from "@/lib/midtrans";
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
        { error: "Hanya owner yang dapat mengubah konfigurasi pembayaran Midtrans" },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      environment?: PaymentEnvironment;
      merchantId?: string;
      serverKey?: string;
      isEnabled?: boolean;
      password?: string;
    };

    const verified = await verifyAccountPassword(ctx.user.email, body.password);
    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error },
        { status: verified.status }
      );
    }

    const environment: PaymentEnvironment =
      body.environment === "production" ? "production" : "sandbox";
    const merchantId =
      typeof body.merchantId === "string" && body.merchantId.trim()
        ? body.merchantId.trim()
        : null;
    const rawServerKey =
      typeof body.serverKey === "string" ? body.serverKey.trim() : "";
    const isEnabled = Boolean(body.isEnabled);

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("tenant_payment_configs")
      .select(
        "tenant_id, environment, server_key_encrypted, server_key_iv, server_key_hint, key_version"
      )
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<
        Pick<
          TenantPaymentConfig,
          | "tenant_id"
          | "environment"
          | "server_key_encrypted"
          | "server_key_iv"
          | "server_key_hint"
          | "key_version"
        >
      >();

    if (!rawServerKey && !existing) {
      return NextResponse.json(
        { error: "Server Key Midtrans wajib diisi untuk setup pertama" },
        { status: 400 }
      );
    }

    if (rawServerKey) {
      const keyErr = validateMidtransServerKey(rawServerKey, environment);
      if (keyErr) {
        return NextResponse.json({ error: keyErr }, { status: 400 });
      }
    } else if (existing && existing.environment !== environment) {
      return NextResponse.json(
        {
          error:
            "Server Key baru wajib diisi saat mengganti environment antara Sandbox dan Production",
        },
        { status: 400 }
      );
    }

    if (rawServerKey && existing) {
      let keyChanged = true;
      try {
        keyChanged =
          decryptServerKey(existing.server_key_encrypted, existing.server_key_iv) !==
          rawServerKey;
      } catch {
        keyChanged = true;
      }

      // Webhooks and status checks for in-flight QRIS charges are verified with the current key
      if (keyChanged) {
        const { count: pendingCount, error: pendingErr } = await admin
          .from("transactions")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", ctx.tenant.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString());
        if (pendingErr) {
          return NextResponse.json(
            { error: "Gagal memeriksa transaksi yang sedang berjalan" },
            { status: 500 }
          );
        }
        if ((pendingCount ?? 0) > 0) {
          return NextResponse.json(
            {
              error: `Masih ada ${pendingCount} transaksi QRIS yang menunggu pembayaran. Tunggu hingga selesai atau kedaluwarsa sebelum mengganti Server Key.`,
              code: "PENDING_TRANSACTIONS",
            },
            { status: 409 }
          );
        }
      }
    }

    const secretFields = rawServerKey
      ? (() => {
          const enc = encryptServerKey(rawServerKey);
          return {
            server_key_encrypted: enc.encrypted,
            server_key_iv: enc.iv,
            server_key_hint: enc.hint,
            key_version: enc.keyVersion,
          };
        })()
      : {
          server_key_encrypted: existing!.server_key_encrypted,
          server_key_iv: existing!.server_key_iv,
          server_key_hint: existing!.server_key_hint,
          key_version: existing!.key_version,
        };

    const { data: saved, error } = await admin
      .from("tenant_payment_configs")
      .upsert(
        {
          tenant_id: ctx.tenant.id,
          provider: "midtrans",
          environment,
          merchant_id: merchantId,
          ...secretFields,
          is_enabled: isEnabled,
        },
        { onConflict: "tenant_id" }
      )
      .select(
        "tenant_id, provider, environment, merchant_id, server_key_hint, is_enabled, updated_at"
      )
      .single();

    if (error || !saved) {
      return NextResponse.json(
        { error: error?.message || "Gagal menyimpan konfigurasi Midtrans" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      saved: true,
      config: {
        environment: saved.environment,
        merchantId: saved.merchant_id,
        serverKeyHint: saved.server_key_hint,
        isEnabled: saved.is_enabled,
        updatedAt: saved.updated_at,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
