"use client";

import { useMemo, useState } from "react";
import { formatIdr } from "@/lib/utils";
import {
  HigSegmented,
  HigSettingsRow,
  HigSettingsSection,
} from "@/components/ui/hig-settings";

export interface DailyRevenuePoint {
  dateKey: string;
  label: string;
  totalIdr: number;
  count: number;
  sessionIdr: number;
  reprintIdr: number;
}

export interface DeviceRevenuePoint {
  deviceId: string;
  deviceName: string;
  totalIdr: number;
  count: number;
}

export function RevenueAnalytics({
  dailySeries30d,
  deviceRevenue30d,
}: {
  dailySeries30d: DailyRevenuePoint[];
  deviceRevenue30d: DeviceRevenuePoint[];
}) {
  const [range, setRange] = useState<"7d" | "30d">("7d");

  const activeSeries = useMemo(() => {
    return range === "7d" ? dailySeries30d.slice(-7) : dailySeries30d;
  }, [dailySeries30d, range]);

  const summary = useMemo(() => {
    let totalIdr = 0;
    let count = 0;
    let sessionIdr = 0;
    let reprintIdr = 0;
    let maxDailyIdr = 0;

    for (const day of activeSeries) {
      totalIdr += day.totalIdr;
      count += day.count;
      sessionIdr += day.sessionIdr;
      reprintIdr += day.reprintIdr;
      if (day.totalIdr > maxDailyIdr) maxDailyIdr = day.totalIdr;
    }

    return { totalIdr, count, sessionIdr, reprintIdr, maxDailyIdr };
  }, [activeSeries]);

  return (
    <HigSettingsSection
      title="Analitik Omzet"
      action={
        <HigSegmented
          ariaLabel="Rentang analitik omzet"
          value={range}
          onChange={setRange}
          options={[
            { value: "7d", label: "7 Hari" },
            { value: "30d", label: "30 Hari" },
          ]}
        />
      }
    >
      <HigSettingsRow stacked>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              Total Omzet ({range === "7d" ? "7 Hari" : "30 Hari"})
            </p>
            <p className="mt-0.5 text-lg font-extrabold tracking-tight text-foreground tabular-nums">
              {formatIdr(summary.totalIdr)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              Transaksi Sukses
            </p>
            <p className="mt-0.5 text-lg font-extrabold tracking-tight text-foreground tabular-nums">
              {summary.count}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              Sesi vs Cetak Ulang
            </p>
            <p className="mt-0.5 text-xs font-semibold text-foreground tabular-nums">
              {formatIdr(summary.sessionIdr)} ·{" "}
              <span className="text-[hsl(var(--warn-fg))]">
                {formatIdr(summary.reprintIdr)}
              </span>
            </p>
          </div>
        </div>

        <div className="pt-2">
          <div className="flex h-36 items-end gap-1 sm:gap-1.5">
            {activeSeries.map((day) => {
              const heightPct =
                summary.maxDailyIdr > 0
                  ? Math.max(
                      day.totalIdr > 0 ? 8 : 3,
                      Math.round((day.totalIdr / summary.maxDailyIdr) * 100)
                    )
                  : 3;

              return (
                <div
                  key={day.dateKey}
                  title={`${day.label} (${day.dateKey}): ${formatIdr(day.totalIdr)} · ${day.count} transaksi`}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <div className="flex w-full flex-1 items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-[4px] transition-colors ${
                        day.totalIdr > 0
                          ? "bg-primary/80 group-hover:bg-primary"
                          : "bg-border/60"
                      }`}
                    />
                  </div>
                  {(range === "7d" ||
                    day === activeSeries[0] ||
                    day === activeSeries[Math.floor(activeSeries.length / 2)] ||
                    day === activeSeries[activeSeries.length - 1]) && (
                    <span className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {day.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </HigSettingsRow>

      {deviceRevenue30d.length > 0 && (
        <HigSettingsRow
          label="Omzet per Perangkat (30 Hari)"
          description="Kontribusi tiap mesin kiosk berstatus paid"
          stacked
        >
          <div className="space-y-2">
            {deviceRevenue30d.map((item) => (
              <div
                key={item.deviceId}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate font-medium text-foreground">
                  {item.deviceName}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {formatIdr(item.totalIdr)}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({item.count})
                  </span>
                </span>
              </div>
            ))}
          </div>
        </HigSettingsRow>
      )}
    </HigSettingsSection>
  );
}
