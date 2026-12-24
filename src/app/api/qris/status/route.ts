import { NextResponse } from "next/server";
import { authenticateKioskUser } from "@/lib/apiAuth";
import type { Transaction } from "@/types/database";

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

    let query = auth.admin
      .from("transactions")
      .select("*")
      .eq("tenant_id", auth.tenant.id);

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
      paidAt: tx.paid_at,
      expiresAt: tx.expires_at,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
