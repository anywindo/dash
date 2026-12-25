import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatIdr, isDeviceOnline } from "@/lib/utils";
import type { KioskDevice, Transaction } from "@/types/database";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  HigSettingsHeader,
  HigSettingsPane,
  HigSettingsRow,
  HigSettingsSection,
} from "@/components/ui/hig-settings";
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

  const allClear =
    Boolean(payCfg?.is_enabled) &&
    maintenanceDevices.length === 0 &&
    inactiveLicenseDevices.length === 0 &&
    lowPaperDevices.length === 0;

  return (
    <HigSettingsPane>
      <HigSettingsHeader title="Ringkasan Operasional" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                Perangkat Online
              </span>
              <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
              {onlineCount} / {devices.length}
            </div>
            <p className="text-xs text-muted-foreground">
              {devices.length - onlineCount} perangkat offline
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                Transaksi Sukses
              </span>
              <ReceiptText className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
              {paidToday.length}
            </div>
            <p className="text-xs text-muted-foreground">Hari ini (WIB)</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                Omzet Hari Ini
              </span>
              <Wallet className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
              {formatIdr(revenueToday)}
            </div>
            <p className="text-xs text-muted-foreground">Status pembayaran paid</p>
          </CardContent>
        </Card>
      </div>

      <HigSettingsSection title="Peringatan & Status Cepat">
        {!payCfg?.is_enabled && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-[hsl(var(--warn-fg))]" />}
            label="Pembayaran Midtrans belum aktif"
            description="Pembayaran Midtrans belum diaktifkan atau Server Key belum diisi."
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/settings">Atur Midtrans</Link>
            </Button>
          </HigSettingsRow>
        )}

        {maintenanceDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-[hsl(var(--warn-fg))]" />}
            label={`${maintenanceDevices.length} perangkat dalam Mode Maintenance`}
            description={maintenanceDevices.map((d) => d.device_name).join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Cek Perangkat</Link>
            </Button>
          </HigSettingsRow>
        )}

        {inactiveLicenseDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
            label={`${inactiveLicenseDevices.length} perangkat lisensi tidak aktif`}
            description={inactiveLicenseDevices.map((d) => d.device_name).join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Cek Perangkat</Link>
            </Button>
          </HigSettingsRow>
        )}

        {lowPaperDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-[hsl(var(--warn-fg))]" />}
            label="Kertas cetak hampir habis"
            description={lowPaperDevices
              .map(
                (d) =>
                  `${d.device_name} (~${Math.max(0, d.paper_capacity - d.print_count)} lbr)`
              )
              .join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Kelola Kertas</Link>
            </Button>
          </HigSettingsRow>
        )}

        {allClear && (
          <HigSettingsRow
            icon={<CheckCircle2 className="h-4 w-4 text-[hsl(var(--ok-fg))]" />}
            label="Semua sistem operasional normal"
            description="Perangkat dan pembayaran Midtrans siap menerima transaksi."
          />
        )}
      </HigSettingsSection>

      <HigSettingsSection
        title="Status Perangkat"
        action={
          devices.length > 0 ? (
            <Link
              href="/dashboard/devices"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Kelola semua
            </Link>
          ) : undefined
        }
      >
        {devices.length === 0 ? (
          <HigSettingsRow
            label="Belum ada perangkat kiosk terdaftar"
            description="Login menggunakan akun tenant ini di aplikasi desktop iBooth untuk mendaftarkan mesin."
          />
        ) : (
          devices.slice(0, 5).map((device) => {
            const online = isDeviceOnline(device.last_seen_at);
            const remainingPaper =
              device.paper_capacity > 0
                ? Math.max(0, device.paper_capacity - device.print_count)
                : null;

            return (
              <HigSettingsRow
                key={device.id}
                label={
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        online ? "bg-[hsl(var(--ok-fg))]" : "bg-input"
                      }`}
                    />
                    <span>{device.device_name}</span>
                  </span>
                }
                description={
                  <span className="font-mono text-[11px]">
                    {device.device_id}
                  </span>
                }
              >
                <div className="flex flex-wrap items-center gap-3">
                  {device.maintenance_mode && (
                    <span className="text-xs font-semibold text-[hsl(var(--warn-fg))]">
                      Maintenance
                    </span>
                  )}
                  {remainingPaper !== null && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      ~{remainingPaper} lbr
                    </span>
                  )}
                  <span
                    className={`text-xs font-semibold ${
                      online
                        ? "text-[hsl(var(--ok-fg))]"
                        : "text-muted-foreground"
                    }`}
                  >
                    {online ? "Online" : "Offline"}
                  </span>
                </div>
              </HigSettingsRow>
            );
          })
        )}
      </HigSettingsSection>
    </HigSettingsPane>
  );
}
