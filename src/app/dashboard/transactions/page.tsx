import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice, Transaction } from "@/types/database";
import { TransactionList } from "@/components/dashboard/transaction-list";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const [txRes, devicesRes] = await Promise.all([
    admin
      .from("transactions")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<Transaction[]>(),
    admin
      .from("kiosk_devices")
      .select("id, device_name")
      .eq("tenant_id", ctx.tenant.id)
      .returns<Pick<KioskDevice, "id" | "device_name">[]>(),
  ]);

  const deviceNameById: Record<string, string> = {};
  for (const d of devicesRes.data ?? []) {
    deviceNameById[d.id] = d.device_name;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-[-0.03em]">Log Transaksi QRIS</h1>
        <p className="text-sm text-muted-foreground">
          Verifikasi cepat status pembayaran pelanggan berdasarkan Order ID.
        </p>
      </div>

      <TransactionList
        tenantId={ctx.tenant.id}
        initialTransactions={txRes.data ?? []}
        deviceNameById={deviceNameById}
      />
    </div>
  );
}
