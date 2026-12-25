import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatIdr, isDeviceOnline } from "@/lib/utils";
import type { KioskDevice, Transaction } from "@/types/database";
import {
  RevenueAnalytics,
  type DailyRevenuePoint,
  type DeviceRevenuePoint,
} from "@/components/dashboard/revenue-analytics";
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

function getWibDateStr(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(0, 10);
}

function getJakartaStartOfTodayIso(): string {
  return new Date(`${getWibDateStr(new Date())}T00:00:00+07:00`).toISOString();
}

function getJakartaStartOf30DaysAgoIso(): string {
  const todayWib = getWibDateStr(new Date());
  const todayStartMs = new Date(`${todayWib}T00:00:00+07:00`).getTime();
  return new Date(todayStartMs - 29 * 86_400_000).toISOString();
}

export default async function DashboardOverviewPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const startOfTodayIso = getJakartaStartOfTodayIso();
  const startOf30dIso = getJakartaStartOf30DaysAgoIso();

  const [devicesRes, paid30dRes, payCfgRes] = await Promise.all([
    admin
      .from("kiosk_devices")
      .select("*")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: false })
      .returns<KioskDevice[]>(),
    admin
      .from("transactions")
      .select("id, amount_idr, paid_at, transaction_type, device_id")
      .eq("tenant_id", ctx.tenant.id)
      .eq("status", "paid")
      .gte("paid_at", startOf30dIso)
      .returns<
        Pick<
          Transaction,
          "id" | "amount_idr" | "paid_at" | "transaction_type" | "device_id"
        >[]
      >(),
    admin
      .from("tenant_payment_configs")
      .select("is_enabled, environment")
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle<{ is_enabled: boolean; environment: string }>(),
  ]);

  const devices = devicesRes.data ?? [];
  const paid30d = paid30dRes.data ?? [];
  const todayStartMs = new Date(startOfTodayIso).getTime();
  const paidToday = paid30d.filter(
    (tx) => tx.paid_at && new Date(tx.paid_at).getTime() >= todayStartMs
  );
  const payCfg = payCfgRes.data;

  const dailyMap = new Map<string, DailyRevenuePoint>();
  for (let i = 29; i >= 0; i -= 1) {
    const dayDate = new Date(todayStartMs - i * 86_400_000);
    const dateKey = getWibDateStr(dayDate);
    const label = dayDate.toLocaleDateString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
    });
    dailyMap.set(dateKey, {
      dateKey,
      label,
      totalIdr: 0,
      count: 0,
      sessionIdr: 0,
      reprintIdr: 0,
    });
  }

  const deviceNameById = new Map(devices.map((d) => [d.id, d.device_name]));
  const deviceRevMap = new Map<string, DeviceRevenuePoint>();

  for (const tx of paid30d) {
    if (tx.paid_at) {
      const dateKey = getWibDateStr(new Date(tx.paid_at));
      const point = dailyMap.get(dateKey);
      if (point) {
        point.totalIdr += tx.amount_idr;
        point.count += 1;
        if (tx.transaction_type === "reprint") {
          point.reprintIdr += tx.amount_idr;
        } else {
          point.sessionIdr += tx.amount_idr;
        }
      }
    }

    const devKey = tx.device_id ?? "__unbound__";
    const devEntry = deviceRevMap.get(devKey) ?? {
      deviceId: devKey,
      deviceName: tx.device_id
        ? deviceNameById.get(tx.device_id) ?? "Kiosk"
        : "Perangkat dilepas",
      totalIdr: 0,
      count: 0,
    };
    devEntry.totalIdr += tx.amount_idr;
    devEntry.count += 1;
    deviceRevMap.set(devKey, devEntry);
  }

  const dailySeries30d = Array.from(dailyMap.values());
  const deviceRevenue30d = Array.from(deviceRevMap.values()).sort(
    (a, b) => b.totalIdr - a.totalIdr
  );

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

      <RevenueAnalytics
        dailySeries30d={dailySeries30d}
        deviceRevenue30d={deviceRevenue30d}
      />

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
