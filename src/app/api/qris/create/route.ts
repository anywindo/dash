import { NextResponse } from "next/server";
import { authenticateKioskDevice } from "@/lib/apiAuth";
import { decryptServerKey } from "@/lib/crypto";
import { chargeMidtransQris, generateOrderId } from "@/lib/midtrans";
import { resolveQrisChargeAmount } from "@/lib/pricing";
import { checkRateLimit } from "@/lib/rateLimit";
import type {
  TenantPaymentConfig,
  Transaction,
  TransactionType,
} from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      deviceId?: string;
      tenantId?: string;
      transactionType?: unknown;
      amountIdr?: unknown;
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

    const deviceLimit = checkRateLimit(
      `qris:create:${auth.device.id}`,
      20,
      60_000
    );
    if (!deviceLimit.allowed) {
      return NextResponse.json(
        {
          error: "Terlalu banyak permintaan QRIS, coba lagi sebentar lagi.",
          code: "RATE_LIMITED",
        },
        {
          status: 429,
          headers: { "Retry-After": String(deviceLimit.retryAfterSeconds) },
        }
      );
    }

    if (auth.device.license_status !== "active") {
      return NextResponse.json(
        {
          error: `Lisensi perangkat berstatus ${auth.device.license_status}`,
          code: "LICENSE_INACTIVE",
          licenseStatus: auth.device.license_status,
        },
        { status: 403 }
      );
    }

    if (auth.device.maintenance_mode) {
      return NextResponse.json(
        {
          error:
            auth.device.maintenance_message ||
            "Mesin sedang dalam mode maintenance",
          code: "MAINTENANCE_MODE",
        },
        { status: 423 }
      );
    }

    const { data: paymentConfig, error: cfgErr } = await auth.admin
      .from("tenant_payment_configs")
      .select("*")
      .eq("tenant_id", auth.tenant.id)
      .maybeSingle<TenantPaymentConfig>();

    if (cfgErr) {
      return NextResponse.json({ error: cfgErr.message }, { status: 500 });
    }

    if (!paymentConfig || !paymentConfig.is_enabled) {
      return NextResponse.json(
        {
          error: "Pembayaran QRIS Midtrans belum diaktifkan oleh pemilik tenant",
          code: "PAYMENT_NOT_CONFIGURED",
        },
        { status: 400 }
      );
    }

    const serverKey = decryptServerKey(
      paymentConfig.server_key_encrypted,
      paymentConfig.server_key_iv
    );

    let transactionType: TransactionType = "session";
    if (body.transactionType !== undefined) {
      if (
        body.transactionType !== "session" &&
        body.transactionType !== "reprint"
      ) {
        return NextResponse.json(
          { error: "transactionType tidak valid" },
          { status: 400 }
        );
      }
      transactionType = body.transactionType;
    }

    const pricing = resolveQrisChargeAmount({
      transactionType,
      defaultPriceIdr: auth.tenant.default_price_idr,
      tenantReprintPriceIdr: auth.tenant.reprint_price_idr,
      requestedAmountIdr: body.amountIdr,
    });
    if (!pricing.ok) {
      return NextResponse.json({ error: pricing.error }, { status: 400 });
    }
    const amountIdr = pricing.amountIdr;

    const orderId = generateOrderId(auth.tenant.id);
    const isReprint = transactionType === "reprint";

    const charge = await chargeMidtransQris({
      serverKey,
      environment: paymentConfig.environment,
      orderId,
      amountIdr,
      expirySeconds: auth.tenant.qris_expiry_seconds,
      merchantName: auth.tenant.merchant_name,
      itemId: isReprint ? "photobooth-reprint" : "photobooth-session",
      itemName: isReprint
        ? `Cetak Ulang Photobooth (${auth.tenant.merchant_name.slice(0, 23)})`
        : undefined,
    });

    const { data: tx, error: txErr } = await auth.admin
      .from("transactions")
      .insert({
        tenant_id: auth.tenant.id,
        device_id: auth.device.id,
        order_id: charge.orderId,
        provider: "midtrans",
        transaction_type: transactionType,
        provider_tx_id: charge.providerTxId,
        amount_idr: amountIdr,
        qr_string: charge.qrString,
        status: "pending",
        expires_at: charge.expiresAt,
      })
      .select("*")
      .single<Transaction>();

    if (txErr || !tx) {
      return NextResponse.json(
        { error: txErr?.message || "Gagal menyimpan transaksi QRIS" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        transactionId: tx.id,
        orderId: tx.order_id,
        amountIdr: tx.amount_idr,
        qrString: tx.qr_string,
        qrImageUrl: charge.qrImageUrl,
        expiresAt: tx.expires_at,
        merchantName: auth.tenant.merchant_name,
        transactionType: tx.transaction_type,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create QRIS" },
      { status: 502 }
    );
  }
}
