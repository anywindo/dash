import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatIdr, isDeviceOnline } from "@/lib/utils";
import type {
  CommandStatus,
  CommandType,
  DeviceCommand,
  KioskDevice,
  Transaction,
  TransactionStatus,
  Voucher,
} from "@/types/database";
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
  Printer,
  ReceiptText,
  Terminal,
  TicketPercent,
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

function formatWibShort(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function txStatusTextClass(status: TransactionStatus): string {
  switch (status) {
    case "paid":
      return "text-[hsl(var(--ok-fg))]";
    case "pending":
      return "text-[hsl(var(--warn-fg))]";
    case "failed":
    case "cancelled":
      return "text-destructive";
    default:
      return "text-muted-foreground";
  }
}

function formatCommandType(type: CommandType): string {
  switch (type) {
    case "grant_free_session":
      return "Sesi Gratis";
    case "test_print":
      return "Test Print";
    case "test_camera":
      return "Tes Kamera";
    case "reset_to_idle":
      return "Reset Layar";
    case "unlock_settings":
      return "Buka Setelan";
    case "reload_ui":
      return "Reload UI";
    case "restart_app":
      return "Restart Aplikasi";
    case "force_logout":
      return "Force Logout";
    case "update_hardware_settings":
      return "Update Hardware";
    case "sync_local_templates":
      return "Sinkronkan Template";
  }
}

function formatCommandStatus(status: CommandStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "acknowledged":
      return { label: "Diterima", className: "text-[hsl(var(--ok-fg))]" };
    case "pending":
      return { label: "Menunggu", className: "text-[hsl(var(--warn-fg))]" };
    case "expired":
      return { label: "Kedaluwarsa", className: "text-muted-foreground" };
  }
}

function formatVoucherDiscount(v: Pick<Voucher, "discount_type" | "discount_value">): string {
  if (v.discount_type === "free") return "Gratis";
  if (v.discount_type === "percent") return `${v.discount_value}%`;
  return formatIdr(v.discount_value);
}

function isHardwareIssue(status: string | null | undefined): boolean {
  if (!status) return false;
  const s = status.toLowerCase();
  return s === "error" || s === "disconnected" || s === "offline";
}

export default async function DashboardOverviewPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const startOfTodayIso = getJakartaStartOfTodayIso();
  const startOf30dIso = getJakartaStartOf30DaysAgoIso();

  const [devicesRes, paid30dRes, payCfgRes, recentTxRes, vouchersRes, recentCmdsRes] =
    await Promise.all([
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
      admin
        .from("transactions")
        .select(
          "id, order_id, amount_idr, status, transaction_type, device_id, created_at, paid_at"
        )
        .eq("tenant_id", ctx.tenant.id)
        .order("created_at", { ascending: false })
        .limit(5)
        .returns<
          Pick<
            Transaction,
            | "id"
            | "order_id"
            | "amount_idr"
            | "status"
            | "transaction_type"
            | "device_id"
            | "created_at"
            | "paid_at"
          >[]
        >(),
      admin
        .from("vouchers")
        .select(
          "id, code, discount_type, discount_value, max_uses, used_count, is_active, expires_at"
        )
        .eq("tenant_id", ctx.tenant.id)
        .order("created_at", { ascending: false })
        .limit(20)
        .returns<
          Pick<
            Voucher,
            | "id"
            | "code"
            | "discount_type"
            | "discount_value"
            | "max_uses"
            | "used_count"
            | "is_active"
            | "expires_at"
          >[]
        >(),
      admin
        .from("device_commands")
        .select("id, device_id, command_type, status, created_at")
        .eq("tenant_id", ctx.tenant.id)
        .order("created_at", { ascending: false })
        .limit(4)
        .returns<
          Pick<
            DeviceCommand,
            "id" | "device_id" | "command_type" | "status" | "created_at"
          >[]
        >(),
    ]);

  const devices = devicesRes.data ?? [];
  const paid30d = paid30dRes.data ?? [];
  const recentTx = recentTxRes.data ?? [];
  const allVouchers = vouchersRes.data ?? [];
  const recentCmds = recentCmdsRes.data ?? [];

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
  const offlineDevices = devices.filter((d) => !isDeviceOnline(d.last_seen_at));
  const revenueToday = paidToday.reduce((sum, tx) => sum + tx.amount_idr, 0);
  const sessionTodayCount = paidToday.filter(
    (tx) => tx.transaction_type !== "reprint"
  ).length;
  const reprintTodayCount = paidToday.length - sessionTodayCount;

  const yesterdayRevenue =
    dailySeries30d.length >= 2
      ? dailySeries30d[dailySeries30d.length - 2].totalIdr
      : 0;
  const avgTicket =
    paidToday.length > 0 ? Math.round(revenueToday / paidToday.length) : 0;

  let revenueSubtitle = "Status pembayaran paid";
  if (yesterdayRevenue > 0) {
    const pct = Math.round(
      ((revenueToday - yesterdayRevenue) / yesterdayRevenue) * 100
    );
    revenueSubtitle = `${pct >= 0 ? `+${pct}` : pct}% vs kemarin`;
  } else if (paidToday.length > 0) {
    revenueSubtitle = `Rata-rata ${formatIdr(avgTicket)} / transaksi`;
  }

  const totalPaperCapacity = devices.reduce(
    (sum, d) => sum + Math.max(0, d.paper_capacity),
    0
  );
  const totalPrints = devices.reduce(
    (sum, d) => sum + Math.max(0, d.print_count),
    0
  );
  const totalRemainingPaper = devices.reduce(
    (sum, d) =>
      sum +
      (d.paper_capacity > 0
        ? Math.max(0, d.paper_capacity - d.print_count)
        : 0),
    0
  );

  const maintenanceDevices = devices.filter((d) => d.maintenance_mode);
  const inactiveLicenseDevices = devices.filter(
    (d) => d.license_status !== "active"
  );
  const paperThreshold = ctx.tenant.alert_low_paper_threshold ?? 15;
  const lowPaperDevices = devices.filter(
    (d) =>
      d.paper_capacity > 0 && d.paper_capacity - d.print_count <= paperThreshold
  );
  const lowDiskDevices = devices.filter(
    (d) => d.disk_free_mb != null && d.disk_free_mb < 1024
  );
  const hardwareIssueDevices = devices.filter(
    (d) =>
      isDeviceOnline(d.last_seen_at) &&
      (isHardwareIssue(d.camera_status) || isHardwareIssue(d.printer_status))
  );

  const nowMs = Date.now();
  const activeVouchers = allVouchers.filter((v) => {
    if (!v.is_active) return false;
    if (v.used_count >= v.max_uses) return false;
    if (v.expires_at && new Date(v.expires_at).getTime() <= nowMs) return false;
    return true;
  });
  const totalVoucherUses = allVouchers.reduce(
    (sum, v) => sum + v.used_count,
    0
  );

  const allClear =
    Boolean(payCfg?.is_enabled) &&
    offlineDevices.length === 0 &&
    maintenanceDevices.length === 0 &&
    inactiveLicenseDevices.length === 0 &&
    lowPaperDevices.length === 0 &&
    lowDiskDevices.length === 0 &&
    hardwareIssueDevices.length === 0;

  return (
    <HigSettingsPane>
      <HigSettingsHeader title="Ringkasan Operasional" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              {devices.length === 0
                ? "Belum ada mesin terdaftar"
                : offlineDevices.length === 0
                  ? "Semua mesin online"
                  : `${offlineDevices.length} perangkat offline`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                Transaksi Hari Ini
              </span>
              <ReceiptText className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
              {paidToday.length}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {sessionTodayCount} sesi · {reprintTodayCount} cetak ulang
            </p>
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
            <p className="text-xs text-muted-foreground tabular-nums">
              {revenueSubtitle}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.04em] text-muted-foreground">
                Sisa Kertas &amp; Cetak
              </span>
              <Printer className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="text-3xl font-extrabold tracking-[-0.03em] text-foreground tabular-nums">
              {totalPaperCapacity > 0
                ? `~${totalRemainingPaper} lbr`
                : totalPrints}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {totalPaperCapacity > 0
                ? `${totalPrints} total cetak · ${
                    lowPaperDevices.length > 0
                      ? `${lowPaperDevices.length} perlu isi ulang`
                      : "Stok kertas aman"
                  }`
                : "Total foto tercetak"}
            </p>
          </CardContent>
        </Card>
      </div>

      <RevenueAnalytics
        key={ctx.tenant.id}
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
              <Link href="/dashboard/settings/payment">Atur Midtrans</Link>
            </Button>
          </HigSettingsRow>
        )}

        {offlineDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-[hsl(var(--warn-fg))]" />}
            label={`${offlineDevices.length} perangkat offline`}
            description={offlineDevices.map((d) => d.device_name).join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Cek Perangkat</Link>
            </Button>
          </HigSettingsRow>
        )}

        {hardwareIssueDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
            label="Masalah kamera atau printer terdeteksi"
            description={hardwareIssueDevices
              .map(
                (d) =>
                  `${d.device_name} (Kamera: ${d.camera_status}, Printer: ${d.printer_status})`
              )
              .join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Cek Hardware</Link>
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

        {lowDiskDevices.length > 0 && (
          <HigSettingsRow
            icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
            label="Penyimpanan perangkat hampir penuh"
            description={lowDiskDevices
              .map((d) => `${d.device_name} (${d.disk_free_mb} MB tersisa)`)
              .join(", ")}
          >
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/devices">Cek Perangkat</Link>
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
        title="Transaksi Terbaru"
        action={
          <Link
            href="/dashboard/transactions"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Lihat semua
          </Link>
        }
      >
        {recentTx.length === 0 ? (
          <HigSettingsRow
            label="Belum ada transaksi tercatat"
            description="Transaksi QRIS dari mesin kiosk akan muncul secara otomatis di sini."
          />
        ) : (
          recentTx.map((tx) => {
            const devName = tx.device_id
              ? deviceNameById.get(tx.device_id) ?? "Kiosk"
              : "Perangkat dilepas";
            const typeLabel =
              tx.transaction_type === "reprint" ? "Cetak Ulang" : "Sesi";
            return (
              <HigSettingsRow
                key={tx.id}
                label={
                  <span className="font-mono text-xs font-semibold">
                    {tx.order_id}
                  </span>
                }
                description={`${devName} · ${typeLabel} · ${formatWibShort(
                  tx.paid_at ?? tx.created_at
                )}`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold tabular-nums text-foreground">
                    {formatIdr(tx.amount_idr)}
                  </span>
                  <span
                    className={`text-xs font-semibold uppercase ${txStatusTextClass(
                      tx.status
                    )}`}
                  >
                    {tx.status}
                  </span>
                </div>
              </HigSettingsRow>
            );
          })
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
                  {device.operation_mode === "free_event" && (
                    <span className="text-xs font-semibold text-primary">
                      Event Gratis
                    </span>
                  )}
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HigSettingsSection
          title="Promo & Voucher Aktif"
          action={
            <Link
              href="/dashboard/settings/vouchers"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Kelola
            </Link>
          }
          footer={`${activeVouchers.length} voucher aktif · ${totalVoucherUses} total pemakaian`}
        >
          {activeVouchers.length === 0 ? (
            <HigSettingsRow
              icon={<TicketPercent className="h-4 w-4 text-muted-foreground" />}
              label="Tidak ada voucher aktif"
              description="Buat kode promo untuk diskon atau sesi gratis di kiosk."
            >
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/settings/vouchers">Buat Voucher</Link>
              </Button>
            </HigSettingsRow>
          ) : (
            activeVouchers.slice(0, 3).map((voucher) => (
              <HigSettingsRow
                key={voucher.id}
                icon={<TicketPercent className="h-4 w-4 text-primary" />}
                label={
                  <span className="font-mono text-xs font-bold">
                    {voucher.code}
                  </span>
                }
                description={`Diskon ${formatVoucherDiscount(voucher)}`}
              >
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {voucher.used_count} / {voucher.max_uses} dipakai
                </span>
              </HigSettingsRow>
            ))
          )}
        </HigSettingsSection>

        <HigSettingsSection
          title="Perintah Jarak Jauh Terbaru"
          action={
            <Link
              href="/dashboard/logs"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Buka log
            </Link>
          }
        >
          {recentCmds.length === 0 ? (
            <HigSettingsRow
              icon={<Terminal className="h-4 w-4 text-muted-foreground" />}
              label="Belum ada perintah jarak jauh"
              description="Perintah seperti sesi gratis, test print, atau reset layar akan tercatat di sini."
            />
          ) : (
            recentCmds.map((cmd) => {
              const statusInfo = formatCommandStatus(cmd.status);
              const devName = deviceNameById.get(cmd.device_id) ?? "Kiosk";
              return (
                <HigSettingsRow
                  key={cmd.id}
                  icon={<Terminal className="h-4 w-4 text-muted-foreground" />}
                  label={formatCommandType(cmd.command_type)}
                  description={`${devName} · ${formatWibShort(cmd.created_at)}`}
                >
                  <span
                    className={`text-xs font-semibold ${statusInfo.className}`}
                  >
                    {statusInfo.label}
                  </span>
                </HigSettingsRow>
              );
            })
          )}
        </HigSettingsSection>
      </div>
    </HigSettingsPane>
  );
}
