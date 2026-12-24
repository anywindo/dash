import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatIdr, isDeviceOnline } from "@/lib/utils";
import type { KioskDevice, Transaction } from "@/types/database";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle2,
  MonitorSmartphone,
  ReceiptText,
  Wallet,
} from "lucide-react";

export const dynamic = "force-dynamic";

function getJakartaStartOfTodayIso(): string {
  const now = new Date();
  const wibNow = new Date(now.getTime() + 7 * 3600 * 1000);
  const wibDateStr = wibNow.toISOString().slice(0, 10);
  return new Date(`${wibDateStr}T00:00:00+07:00`).toISOString();
}

export default async function DashboardOverviewPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const startOfTodayIso = getJakartaStartOfTodayIso();

  const [devicesRes, paidTodayRes, payCfgRes] = await Promise.all([
    admin
      .from("kiosk_devices")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .returns<KioskDevice[]>(),
    admin
      .from("transactions")
      .select("id, amount_idr")
      .eq("tenant_id", ctx.tenant.id)
      .eq("status", "paid")
      .gte("paid_at", startOfTodayIso)
      .returns<Pick<Transaction, "id" | "amount_idr">[]>(),
    admin
      .from("tenant_payment_configs")
      .select("is_enabled, environment")
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<{ is_enabled: boolean; environment: string }>(),
  ]);

  const devices = devicesRes.data ?? [];
  const paidToday = paidTodayRes.data ?? [];
  const payCfg = payCfgRes.data;

  const onlineCount = devices.filter((d) => isDeviceOnline(d.last_seen_at)).length;
  const revenueToday = paidToday.reduce((sum, tx) => sum + tx.amount_idr, 0);

  const maintenanceDevices = devices.filter((d) => d.maintenance_mode);
  const inactiveLicenseDevices = devices.filter(
    (d) => d.license_status !== "active"
  );
  const lowPaperDevices = devices.filter(
    (d) => d.paper_capacity > 0 && d.paper_capacity - d.print_count <= 15
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Ringkasan Operasional</h1>
          <p className="text-sm text-muted-foreground">
            Harga sesi aktif:{" "}
            <span className="font-semibold text-foreground">
              {formatIdr(ctx.tenant.default_price_idr)}
            </span>
          </p>
        </div>
        <Badge variant={payCfg?.is_enabled ? "success" : "warning"}>
          {payCfg?.is_enabled
            ? `QRIS Midtrans (${payCfg.environment})`
            : "QRIS Belum Aktif"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Perangkat Online</CardDescription>
            <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {onlineCount} / {devices.length}
            </div>
            <p className="text-xs text-muted-foreground">
              {devices.length - onlineCount} perangkat offline
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Transaksi Sukses Hari Ini</CardDescription>
            <ReceiptText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{paidToday.length}</div>
            <p className="text-xs text-muted-foreground">Hari ini (WIB)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Omzet Hari Ini</CardDescription>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatIdr(revenueToday)}</div>
            <p className="text-xs text-muted-foreground">Status QRIS paid</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Peringatan &amp; Status Cepat</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!payCfg?.is_enabled && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Pembayaran QRIS Midtrans belum diaktifkan atau Server Key
                  belum diisi.
                </span>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/settings">Atur Midtrans</Link>
              </Button>
            </div>
          )}

          {maintenanceDevices.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {maintenanceDevices.length} perangkat sedang dalam Mode
                  Maintenance:{" "}
                  {maintenanceDevices.map((d) => d.device_name).join(", ")}.
                </span>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/devices">Cek Perangkat</Link>
              </Button>
            </div>
          )}

          {inactiveLicenseDevices.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {inactiveLicenseDevices.length} perangkat memiliki lisensi tidak
                aktif ({inactiveLicenseDevices.map((d) => d.device_name).join(", ")}).
              </span>
            </div>
          )}

          {lowPaperDevices.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Kertas cetak hampir habis pada:{" "}
                  {lowPaperDevices
                    .map(
                      (d) =>
                        `${d.device_name} (~${Math.max(0, d.paper_capacity - d.print_count)} lbr)`
                    )
                    .join(", ")}
                  .
                </span>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/devices">Kelola Kertas</Link>
              </Button>
            </div>
          )}

          {payCfg?.is_enabled &&
            maintenanceDevices.length === 0 &&
            inactiveLicenseDevices.length === 0 &&
            lowPaperDevices.length === 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Semua sistem operasional normal dan siap menerima pembayaran
                  QRIS.
                </span>
              </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
