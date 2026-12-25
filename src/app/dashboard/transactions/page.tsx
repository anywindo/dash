import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { KioskDevice, Transaction } from "@/types/database";
import { TransactionList } from "@/components/dashboard/transaction-list";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();

  await admin
    .from("transactions")
    .update({ status: "expired" })
    .eq("tenant_id", ctx.tenant.id)
    .eq("status", "pending")
    .lte("expires_at", new Date().toISOString());

  const [txRes, devicesRes] = await Promise.all([
    admin
      .from("transactions")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .limit(1000)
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
    <HigSettingsPane>
      <HigSettingsHeader
        title="Log Transaksi"
        subtitle="Verifikasi cepat status pembayaran pelanggan berdasarkan Order ID."
      />

      <TransactionList
        key={ctx.tenant.id}
        tenantId={ctx.tenant.id}
        initialTransactions={txRes.data ?? []}
        deviceNameById={deviceNameById}
        devices={devicesRes.data ?? []}
      />
    </HigSettingsPane>
  );
}
