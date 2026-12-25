"use client";

import { useEffect, useMemo, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatIdr } from "@/lib/utils";
import type {
  Transaction,
  TransactionStatus,
  TransactionType,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTablePagination } from "@/components/ui/data-table-pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HigSegmented } from "@/components/ui/hig-settings";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChevronDown,
  Download,
  RefreshCw,
  Search,
} from "lucide-react";

type DatePreset = "all" | "today" | "7d" | "30d" | "custom";

const STATUS_FILTERS: Array<{ value: "all" | TransactionStatus; label: string }> =
  [
    { value: "all", label: "Semua" },
    { value: "paid", label: "Paid" },
    { value: "pending", label: "Pending" },
    { value: "expired", label: "Expired" },
    { value: "failed", label: "Failed" },
    { value: "cancelled", label: "Cancelled" },
  ];

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "all", label: "Semua Tanggal" },
  { value: "today", label: "Hari Ini" },
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
  { value: "custom", label: "Kustom" },
];

function statusTextClass(status: TransactionStatus): string {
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

function formatWib(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatWibFull(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getWibTodayDateStr(): string {
  const wibNow = new Date(Date.now() + 7 * 3600 * 1000);
  return wibNow.toISOString().slice(0, 10);
}

function csvEscape(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function TransactionList({
  tenantId,
  initialTransactions,
  deviceNameById,
  devices = [],
}: {
  tenantId: string;
  initialTransactions: Transaction[];
  deviceNameById: Record<string, string>;
  devices?: Array<{ id: string; device_name: string }>;
}) {
  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TransactionStatus>(
    "all"
  );
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [deviceFilter, setDeviceFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, datePreset, customFrom, customTo, deviceFilter, typeFilter, pageSize]);

  async function syncTransactionStatus(tx: Transaction) {
    setSyncingId(tx.id);
    try {
      const res = await fetch(`/api/transactions/${tx.id}/sync`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => ({}))) as {
        transaction?: Transaction;
        synced?: boolean;
        error?: string;
      };
      if (!res.ok || !json.transaction) {
        throw new Error(json.error || "Gagal memeriksa status Midtrans");
      }
      const updated = json.transaction;
      setTransactions((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setSelectedTx((prev) => (prev?.id === updated.id ? updated : prev));
      const okMsg =
        updated.status !== tx.status
          ? `Status ${updated.order_id} diperbarui menjadi ${updated.status}.`
          : `Transaksi ${updated.order_id} masih berstatus ${updated.status}.`;
      showToast(okMsg, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memeriksa status Midtrans";
      showToast(msg, "error");
    } finally {
      setSyncingId(null);
    }
  }

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`transactions:${tenantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "transactions",
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const added = payload.new as Transaction;
            setTransactions((prev) =>
              prev.some((t) => t.id === added.id)
                ? prev
                : [added, ...prev].slice(0, 1000)
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Transaction;
            setTransactions((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t))
            );
            setSelectedTx((prev) => (prev?.id === updated.id ? updated : prev));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let minMs: number | null = null;
    let maxMs: number | null = null;

    if (datePreset !== "all") {
      const todayWib = getWibTodayDateStr();
      const todayStartMs = new Date(`${todayWib}T00:00:00+07:00`).getTime();
      if (datePreset === "today") {
        minMs = todayStartMs;
      } else if (datePreset === "7d") {
        minMs = todayStartMs - 6 * 86_400_000;
      } else if (datePreset === "30d") {
        minMs = todayStartMs - 29 * 86_400_000;
      } else if (datePreset === "custom") {
        if (customFrom) {
          minMs = new Date(`${customFrom}T00:00:00+07:00`).getTime();
        }
        if (customTo) {
          maxMs = new Date(`${customTo}T23:59:59.999+07:00`).getTime();
        }
      }
    }

    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (typeFilter !== "all" && tx.transaction_type !== typeFilter) {
        return false;
      }
      if (deviceFilter === "unbound" && tx.device_id !== null) return false;
      if (
        deviceFilter !== "all" &&
        deviceFilter !== "unbound" &&
        tx.device_id !== deviceFilter
      ) {
        return false;
      }
      if (minMs !== null || maxMs !== null) {
        const createdMs = new Date(tx.created_at).getTime();
        if (minMs !== null && createdMs < minMs) return false;
        if (maxMs !== null && createdMs > maxMs) return false;
      }
      if (q) {
        const matchOrder = tx.order_id.toLowerCase().includes(q);
        const matchProvider = (tx.provider_tx_id ?? "")
          .toLowerCase()
          .includes(q);
        if (!matchOrder && !matchProvider) return false;
      }
      return true;
    });
  }, [
    transactions,
    query,
    statusFilter,
    datePreset,
    customFrom,
    customTo,
    deviceFilter,
    typeFilter,
  ]);

  const statusCounts = useMemo(() => {
    const counts: Record<"all" | TransactionStatus, number> = {
      all: transactions.length,
      paid: 0,
      pending: 0,
      expired: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const tx of transactions) {
      counts[tx.status] += 1;
    }
    return counts;
  }, [transactions]);

  const paidSummary = useMemo(() => {
    let paidCount = 0;
    let paidTotal = 0;
    for (const tx of filtered) {
      if (tx.status === "paid") {
        paidCount += 1;
        paidTotal += tx.amount_idr;
      }
    }
    return { paidCount, paidTotal };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  function handleExportCsv() {
    const headers = [
      "Order ID",
      "Jenis",
      "Perangkat",
      "Nominal (IDR)",
      "Status",
      "Provider TX ID",
      "Dibuat (WIB)",
      "Dibayar (WIB)",
      "Kedaluwarsa (WIB)",
    ];
    const rows = filtered.map((tx) => [
      tx.order_id,
      tx.transaction_type === "reprint" ? "Cetak Ulang" : "Sesi",
      tx.device_id
        ? deviceNameById[tx.device_id] ?? "Kiosk"
        : "Perangkat dilepas",
      tx.amount_idr,
      tx.status,
      tx.provider_tx_id ?? "",
      formatWibFull(tx.created_at),
      formatWibFull(tx.paid_at),
      formatWibFull(tx.expires_at),
    ]);

    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map((cell) => csvEscape(cell)).join(","))
        .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ibooth-transactions-${getWibTodayDateStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[12px] border border-border bg-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari order_id / provider_tx_id..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 rounded-[12px] pl-11 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <select
                aria-label="Filter perangkat"
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value)}
                className="h-12 cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Perangkat</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.device_name}
                  </option>
                ))}
                <option value="unbound">Perangkat dilepas</option>
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>

            <div className="relative">
              <select
                aria-label="Filter jenis transaksi"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as "all" | TransactionType)
                }
                className="h-12 cursor-pointer appearance-none rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Jenis</option>
                <option value="session">Sesi Foto</option>
                <option value="reprint">Cetak Ulang</option>
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatusFilter(item.value)}
              className={`touch-filter-pill tabular-nums ${
                statusFilter === item.value ? "is-active" : ""
              }`}
            >
              {item.label} ({statusCounts[item.value]})
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-full overflow-x-auto">
            <HigSegmented
              ariaLabel="Rentang tanggal transaksi"
              value={datePreset}
              onChange={setDatePreset}
              options={DATE_PRESETS}
            />
          </div>

          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {filtered.length} transaksi · {paidSummary.paidCount} paid (
            {formatIdr(paidSummary.paidTotal)})
          </p>
        </div>

        {datePreset === "custom" && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs font-semibold text-muted-foreground">
              Rentang WIB:
            </span>
            <Input
              type="date"
              aria-label="Dari tanggal"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-10 w-auto rounded-[10px] text-xs"
            />
            <span className="text-xs text-muted-foreground">s/d</span>
            <Input
              type="date"
              aria-label="Sampai tanggal"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-10 w-auto rounded-[10px] text-xs"
            />
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada transaksi yang cocok.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2.5 md:hidden">
            {paginated.map((tx) => (
              <Card
                key={tx.id}
                onClick={() => setSelectedTx(tx)}
                className="cursor-pointer transition-colors hover:bg-secondary/40"
              >
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-semibold">
                      {tx.order_id}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      {tx.transaction_type === "reprint" && (
                        <span className="text-xs font-semibold text-[hsl(var(--warn-fg))]">
                          Cetak Ulang
                        </span>
                      )}
                      <span
                        className={`text-xs font-semibold capitalize ${statusTextClass(tx.status)}`}
                      >
                        {tx.status}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold tabular-nums">
                      {formatIdr(tx.amount_idr)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {tx.device_id
                        ? deviceNameById[tx.device_id] ?? "Kiosk"
                        : "Perangkat dilepas"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                    <span>Dibuat: {formatWib(tx.created_at)}</span>
                    <span>Bayar: {formatWib(tx.paid_at)}</span>
                  </div>
                  {tx.status === "pending" && (
                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={syncingId === tx.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          syncTransactionStatus(tx);
                        }}
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${syncingId === tx.id ? "animate-spin" : ""}`}
                        />
                        Cek Status
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-[12px] border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Perangkat</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dibuat (WIB)</TableHead>
                  <TableHead>Dibayar (WIB)</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((tx) => (
                  <TableRow
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-mono text-xs font-medium">
                      {tx.order_id}
                    </TableCell>
                    <TableCell>
                      {tx.transaction_type === "reprint" ? (
                        <span className="text-xs font-semibold text-[hsl(var(--warn-fg))]">
                          Cetak Ulang
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Sesi
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {tx.device_id
                        ? deviceNameById[tx.device_id] ?? "Kiosk"
                        : "Perangkat dilepas"}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatIdr(tx.amount_idr)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-semibold capitalize ${statusTextClass(tx.status)}`}
                      >
                        {tx.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatWib(tx.created_at)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatWib(tx.paid_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      {tx.status === "pending" ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={syncingId === tx.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            syncTransactionStatus(tx);
                          }}
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${syncingId === tx.id ? "animate-spin" : ""}`}
                          />
                          Cek Status
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Detail
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <DataTablePagination
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog
        open={Boolean(selectedTx)}
        onOpenChange={(open) => {
          if (!open) setSelectedTx(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Transaksi</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {selectedTx?.order_id}
            </DialogDescription>
          </DialogHeader>

          {selectedTx && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-y-2 rounded-[10px] border border-border bg-background/60 p-3.5">
                <span className="text-muted-foreground">Status</span>
                <span
                  className={`font-semibold capitalize ${statusTextClass(selectedTx.status)}`}
                >
                  {selectedTx.status}
                </span>

                <span className="text-muted-foreground">Jenis</span>
                <span className="font-medium">
                  {selectedTx.transaction_type === "reprint"
                    ? "Cetak Ulang"
                    : "Sesi Photobooth"}
                </span>

                <span className="text-muted-foreground">Nominal</span>
                <span className="font-bold tabular-nums">
                  {formatIdr(selectedTx.amount_idr)}
                </span>

                <span className="text-muted-foreground">Perangkat</span>
                <span className="font-medium">
                  {selectedTx.device_id
                    ? deviceNameById[selectedTx.device_id] ?? "Kiosk"
                    : "Perangkat dilepas"}
                </span>

                <span className="text-muted-foreground">Provider TX ID</span>
                <span className="break-all font-mono">
                  {selectedTx.provider_tx_id ?? "-"}
                </span>

                <span className="text-muted-foreground">Dibuat (WIB)</span>
                <span className="tabular-nums">
                  {formatWibFull(selectedTx.created_at)}
                </span>

                <span className="text-muted-foreground">Dibayar (WIB)</span>
                <span className="tabular-nums">
                  {formatWibFull(selectedTx.paid_at)}
                </span>

                <span className="text-muted-foreground">Kedaluwarsa (WIB)</span>
                <span className="tabular-nums">
                  {formatWibFull(selectedTx.expires_at)}
                </span>
              </div>

              {selectedTx.raw_webhook && (
                <details className="rounded-[10px] border border-border bg-background/40 p-3">
                  <summary className="cursor-pointer font-semibold text-muted-foreground">
                    Payload Webhook / Status Midtrans
                  </summary>
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-foreground">
                    {JSON.stringify(selectedTx.raw_webhook, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          )}

          <DialogFooter>
            {selectedTx?.status === "pending" && (
              <Button
                type="button"
                variant="outline"
                disabled={syncingId === selectedTx.id}
                onClick={() => syncTransactionStatus(selectedTx)}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingId === selectedTx.id ? "animate-spin" : ""}`}
                />
                Cek Status Midtrans
              </Button>
            )}
            <Button type="button" onClick={() => setSelectedTx(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
