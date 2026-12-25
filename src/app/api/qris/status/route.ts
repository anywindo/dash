import { NextResponse } from "next/server";
import { authenticateKioskUser, hasExplicitTenant } from "@/lib/apiAuth";
import { decryptServerKey } from "@/lib/crypto";
import {
  fetchMidtransTransactionStatus,
  mapMidtransStatus,
} from "@/lib/midtrans";
import type { TenantPaymentConfig, Transaction } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get("orderId")?.trim() || null;
    const transactionId = searchParams.get("transactionId")?.trim() || null;
    const tenantId = searchParams.get("tenantId")?.trim() || null;

    if (!orderId && !transactionId) {
      return NextResponse.json(
        { error: "Parameter orderId atau transactionId wajib diisi" },
        { status: 400 }
      );
    }

    const auth = await authenticateKioskUser(request, tenantId);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error, code: auth.code },
        { status: auth.status }
      );
    }

    const allowedTenantIds = hasExplicitTenant(request, tenantId)
      ? [auth.tenant.id]
      : auth.memberships.map((m) => m.tenant.id);

    let query = auth.admin
      .from("transactions")
      .select("*")
      .in("tenant_id", allowedTenantIds);

    if (transactionId) {
      query = query.eq("id", transactionId);
    } else if (orderId) {
      query = query.eq("order_id", orderId);
    }

    const { data: tx, error } = await query.maybeSingle<Transaction>();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!tx) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan" },
        { status: 404 }
      );
    }

    let currentStatus = tx.status;
    let paidAt = tx.paid_at;

    // Active fallback: query Midtrans directly if still pending (handles delayed/misconfigured webhooks)
    if (currentStatus === "pending") {
      const { data: paymentConfig } = await auth.admin
        .from("tenant_payment_configs")
        .select("*")
        .eq("tenant_id", tx.tenant_id)
        .maybeSingle<TenantPaymentConfig>();

      if (paymentConfig) {
        try {
          const serverKey = decryptServerKey(
            paymentConfig.server_key_encrypted,
            paymentConfig.server_key_iv
          );
          const remote = await fetchMidtransTransactionStatus({
            serverKey,
            environment: paymentConfig.environment,
            orderId: tx.order_id,
          });

          if (remote) {
            const mapped = mapMidtransStatus(
              remote.transactionStatus,
              remote.fraudStatus
            );
            const parsedGross = Number(remote.grossAmountRaw);
            const amountMatches =
              Number.isFinite(parsedGross) &&
              Math.round(parsedGross) === tx.amount_idr;

            if (
              mapped &&
              mapped !== "pending" &&
              (mapped !== "paid" || amountMatches)
            ) {
              const nowIso = new Date().toISOString();
              const updatePayload: Record<string, unknown> = {
                status: mapped,
                raw_webhook: remote.raw,
              };
              if (remote.providerTxId) {
                updatePayload.provider_tx_id = remote.providerTxId;
              }
              if (mapped === "paid") {
                updatePayload.paid_at = nowIso;
              }

              const { data: updatedTx } = await auth.admin
                .from("transactions")
                .update(updatePayload)
                .eq("id", tx.id)
                .eq("status", "pending")
                .select("status, paid_at")
                .maybeSingle<{
                  status: Transaction["status"];
                  paid_at: string | null;
                }>();

              if (updatedTx) {
                currentStatus = updatedTx.status;
                paidAt = updatedTx.paid_at;
              }
            }
          }
        } catch {
          // Ignore transient Midtrans status lookup errors and rely on local status / next poll
        }
      }
    }

    if (
      currentStatus === "pending" &&
      new Date(tx.expires_at).getTime() <= Date.now()
    ) {
      const { data: expiredTx } = await auth.admin
        .from("transactions")
        .update({ status: "expired" })
        .eq("id", tx.id)
        .eq("status", "pending")
        .select("status")
        .maybeSingle<{ status: Transaction["status"] }>();
      if (expiredTx) {
        currentStatus = expiredTx.status;
      }
    }

    return NextResponse.json({
      transactionId: tx.id,
      orderId: tx.order_id,
      amountIdr: tx.amount_idr,
      status: currentStatus,
      paidAt,
      expiresAt: tx.expires_at,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
