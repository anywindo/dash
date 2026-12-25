import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptServerKey, verifyMidtransSignature } from "@/lib/crypto";
import {
  fetchMidtransTransactionStatus,
  mapMidtransStatus,
} from "@/lib/midtrans";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import type { TenantPaymentConfig, Transaction } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

interface MidtransWebhookPayload {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
  transaction_status?: unknown;
  fraud_status?: unknown;
  transaction_id?: unknown;
}

export async function POST(request: Request) {
  try {
    const ipLimit = checkRateLimit(
      `webhook:ip:${getClientIp(request)}`,
      120,
      60_000
    );
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many webhook requests" },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
        }
      );
    }

    const payload = (await request.json().catch(() => null)) as
      | MidtransWebhookPayload
      | null;

    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const orderId =
      typeof payload.order_id === "string" ? payload.order_id.trim() : "";

    // Midtrans Dashboard "Test notification URL" sends dummy order_id starting with payment_notif_test_
    if (orderId.startsWith("payment_notif_test_")) {
      return NextResponse.json({ ok: true, test: true });
    }

    const statusCode =
      typeof payload.status_code === "string"
        ? payload.status_code.trim()
        : String(payload.status_code ?? "").trim();
    const grossAmountRaw =
      typeof payload.gross_amount === "string"
        ? payload.gross_amount
        : String(payload.gross_amount ?? "");
    const signatureKey =
      typeof payload.signature_key === "string"
        ? payload.signature_key.trim()
        : "";
    const transactionStatus =
      typeof payload.transaction_status === "string"
        ? payload.transaction_status.trim()
        : "";
    const fraudStatus =
      typeof payload.fraud_status === "string"
        ? payload.fraud_status.trim()
        : null;
    const providerTxId =
      typeof payload.transaction_id === "string"
        ? payload.transaction_id.trim()
        : null;

    if (
      !orderId ||
      !statusCode ||
      !grossAmountRaw ||
      !signatureKey ||
      !transactionStatus
    ) {
      return NextResponse.json(
        { error: "Missing required Midtrans webhook fields" },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: tx, error: txErr } = await admin
      .from("transactions")
      .select("*")
      .eq("order_id", orderId)
      .maybeSingle<Transaction>();

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 500 });
    }
    if (!tx) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }

    const { data: paymentConfig, error: cfgErr } = await admin
      .from("tenant_payment_configs")
      .select("*")
      .eq("tenant_id", tx.tenant_id)
      .maybeSingle<TenantPaymentConfig>();

    if (cfgErr || !paymentConfig) {
      return NextResponse.json(
        { error: "Tenant payment config not found" },
        { status: 500 }
      );
    }

    const serverKey = decryptServerKey(
      paymentConfig.server_key_encrypted,
      paymentConfig.server_key_iv
    );

    const validSignature = verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmountRaw,
      serverKey,
      signatureKey,
    });

    let effectiveStatusCode = statusCode;
    let effectiveGrossAmountRaw = grossAmountRaw;
    let effectiveTransactionStatus = transactionStatus;
    let effectiveFraudStatus = fraudStatus;
    let effectiveProviderTxId = providerTxId;
    let effectivePayload = payload as Record<string, unknown>;
    let verifiedVia: "signature" | "status_api" = "signature";

    if (!validSignature) {
      const incomingMapped = mapMidtransStatus(transactionStatus, fraudStatus);
      // Already-finalized transactions and no-op "pending" notifications never change DB state;
      // acknowledge with 200 so Midtrans stops retrying without spending a /v2/status call.
      if (tx.status !== "pending" || incomingMapped === "pending") {
        return NextResponse.json({
          ok: true,
          status: tx.status,
          ignored: true,
        });
      }

      const fallbackLimit = checkRateLimit(
        `webhook:fallback:${orderId}`,
        3,
        60_000
      );
      if (!fallbackLimit.allowed) {
        return NextResponse.json(
          { error: "Too many unverified webhook status checks" },
          {
            status: 429,
            headers: {
              "Retry-After": String(fallbackLimit.retryAfterSeconds),
            },
          }
        );
      }

      const remote = await fetchMidtransTransactionStatus({
        serverKey,
        environment: paymentConfig.environment,
        orderId,
      });

      if (!remote) {
        return NextResponse.json(
          { error: "Invalid Midtrans signature" },
          { status: 401 }
        );
      }

      verifiedVia = "status_api";
      effectiveStatusCode = remote.statusCode || statusCode;
      effectiveGrossAmountRaw = remote.grossAmountRaw || grossAmountRaw;
      effectiveTransactionStatus = remote.transactionStatus;
      effectiveFraudStatus = remote.fraudStatus;
      effectiveProviderTxId = remote.providerTxId ?? providerTxId;
      effectivePayload = remote.raw;
    }

    const parsedGross = Number(effectiveGrossAmountRaw);
    if (!Number.isFinite(parsedGross) || Math.round(parsedGross) !== tx.amount_idr) {
      return NextResponse.json(
        { error: "Gross amount mismatch" },
        { status: 400 }
      );
    }

    const eventKey = `midtrans:${orderId}:${effectiveTransactionStatus}:${effectiveStatusCode}:${effectiveFraudStatus ?? ""}`;
    const { error: eventErr } = await admin.from("webhook_events").insert({
      provider: "midtrans",
      event_key: eventKey,
      order_id: orderId,
      payload: effectivePayload,
    });

    if (eventErr) {
      if (eventErr.code === "23505") {
        return NextResponse.json({ ok: true, duplicate: true, verifiedVia });
      }
      return NextResponse.json({ error: eventErr.message }, { status: 500 });
    }

    const mappedStatus = mapMidtransStatus(
      effectiveTransactionStatus,
      effectiveFraudStatus
    );
    if (!mappedStatus || mappedStatus === "pending") {
      return NextResponse.json({ ok: true, status: tx.status, verifiedVia });
    }

    if (tx.status !== "pending") {
      return NextResponse.json({
        ok: true,
        status: tx.status,
        ignored: true,
        verifiedVia,
      });
    }

    const updatePayload: Record<string, unknown> = {
      status: mappedStatus,
      raw_webhook: effectivePayload,
    };
    if (effectiveProviderTxId) {
      updatePayload.provider_tx_id = effectiveProviderTxId;
    }
    if (mappedStatus === "paid") {
      updatePayload.paid_at = new Date().toISOString();
    }

    const { error: updateErr } = await admin
      .from("transactions")
      .update(updatePayload)
      .eq("id", tx.id)
      .eq("status", "pending");

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, status: mappedStatus, verifiedVia });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
