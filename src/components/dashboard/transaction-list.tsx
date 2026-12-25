"use client";

import { useEffect, useMemo, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { formatIdr } from "@/lib/utils";
import type { Transaction, TransactionStatus } from "@/types/database";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search } from "lucide-react";

const STATUS_FILTERS: Array<{ value: "all" | TransactionStatus; label: string }> =
  [
    { value: "all", label: "Semua" },
    { value: "paid", label: "Paid" },
    { value: "pending", label: "Pending" },
    { value: "expired", label: "Expired" },
    { value: "failed", label: "Failed" },
    { value: "cancelled", label: "Cancelled" },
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

export function TransactionList({
  tenantId,
  initialTransactions,
  deviceNameById,
}: {
  tenantId: string;
  initialTransactions: Transaction[];
  deviceNameById: Record<string, string>;
}) {
  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TransactionStatus>(
    "all"
  );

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
                : [added, ...prev].slice(0, 200)
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Transaction;
            setTransactions((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t))
            );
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
    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (q && !tx.order_id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, query, statusFilter]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari order_id (IB-...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatusFilter(item.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                statusFilter === item.value
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <p className="px-1 text-xs text-muted-foreground tabular-nums">
        {filtered.length} transaksi · {paidSummary.paidCount} paid (
        {formatIdr(paidSummary.paidTotal)})
      </p>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada transaksi yang cocok.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-2.5 md:hidden">
            {filtered.map((tx) => (
              <Card key={tx.id}>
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((tx) => (
                  <TableRow key={tx.id}>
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
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
