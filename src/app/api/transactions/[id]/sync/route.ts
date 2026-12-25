import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptServerKey } from "@/lib/crypto";
import {
  fetchMidtransTransactionStatus,
  mapMidtransStatus,
} from "@/lib/midtrans";
import type { TenantPaymentConfig, Transaction } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    const { data: tx, error: txErr } = await admin
      .from("transactions")
      .select("*")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<Transaction>();

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 500 });
    }
    if (!tx) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan" },
        { status: 404 }
      );
    }

    if (tx.status !== "pending") {
      return NextResponse.json({ transaction: tx, synced: false });
    }

    const { data: paymentConfig } = await admin
      .from("tenant_payment_configs")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<TenantPaymentConfig>();

    if (paymentConfig) {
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
          const updatePayload: Record<string, unknown> = {
            status: mapped,
            raw_webhook: remote.raw,
          };
          if (remote.providerTxId) {
            updatePayload.provider_tx_id = remote.providerTxId;
          }
          if (mapped === "paid") {
            updatePayload.paid_at = new Date().toISOString();
          }

          const { data: updatedTx } = await admin
            .from("transactions")
            .update(updatePayload)
            .eq("id", tx.id)
            .eq("status", "pending")
            .select("*")
            .maybeSingle<Transaction>();

          return NextResponse.json({
            transaction: updatedTx ?? tx,
            synced: true,
          });
        }
      }
    }

    if (new Date(tx.expires_at).getTime() <= Date.now()) {
      const { data: expiredTx } = await admin
        .from("transactions")
        .update({ status: "expired" })
        .eq("id", tx.id)
        .eq("status", "pending")
        .select("*")
        .maybeSingle<Transaction>();

      return NextResponse.json({
        transaction: expiredTx ?? tx,
        synced: true,
      });
    }

    return NextResponse.json({ transaction: tx, synced: false });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyinkronkan status transaksi",
      },
      { status: 500 }
    );
  }
}
