"use client";

import { useState } from "react";
import { formatIdr } from "@/lib/utils";
import type { Voucher, VoucherDiscountType } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  HigSegmented,
  HigSettingsRow,
  HigSettingsSection,
  HigSwitch,
} from "@/components/ui/hig-settings";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Check, ChevronDown, Copy, Shuffle, TicketPercent, Trash2 } from "lucide-react";

function randomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  // 32 divides 256 evenly, so byte % 32 has no modulo bias
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let out = "IB-";
  for (const byte of bytes) {
    out += chars[byte % chars.length];
  }
  return out;
}

export function VouchersManager({
  initialVouchers,
  devices,
}: {
  initialVouchers: Voucher[];
  devices: Array<{ id: string; device_name: string }>;
}) {
  const [vouchers, setVouchers] = useState<Voucher[]>(initialVouchers);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] =
    useState<VoucherDiscountType>("free");
  const [discountValue, setDiscountValue] = useState("10000");
  const [maxUses, setMaxUses] = useState("1");
  const [deviceId, setDeviceId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const deviceNameById = new Map(devices.map((d) => [d.id, d.device_name]));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/tenant/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          discountType,
          discountValue: discountType === "free" ? 0 : Number(discountValue),
          maxUses: Number(maxUses) || 1,
          deviceId: deviceId || null,
          expiresAt: expiresAt ? `${expiresAt}T23:59:59+07:00` : null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        voucher?: Voucher;
        error?: string;
      };
      if (!res.ok || !json.voucher) {
        throw new Error(json.error || "Gagal membuat voucher");
      }
      setVouchers((prev) => [json.voucher!, ...prev]);
      setCode("");
      const okMsg = `Voucher ${json.voucher.code} berhasil dibuat.`;
      showToast(okMsg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal membuat voucher";
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(voucher: Voucher) {
    setBusyRowId(voucher.id);
    try {
      const res = await fetch(`/api/tenant/vouchers/${voucher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !voucher.is_active }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        voucher?: Voucher;
        error?: string;
      };
      if (!res.ok || !json.voucher) {
        throw new Error(json.error || "Gagal memperbarui voucher");
      }
      setVouchers((prev) =>
        prev.map((v) => (v.id === json.voucher!.id ? json.voucher! : v))
      );
      showToast(
        `Voucher ${json.voucher.code} ${json.voucher.is_active ? "diaktifkan" : "dinonaktifkan"}.`,
        "success"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memperbarui voucher";
      showToast(msg, "error");
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleDelete(voucher: Voucher) {
    setBusyRowId(voucher.id);
    try {
      const res = await fetch(`/api/tenant/vouchers/${voucher.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menghapus voucher");
      }
      setVouchers((prev) => prev.filter((v) => v.id !== voucher.id));
      const okMsg = `Voucher ${voucher.code} dihapus.`;
      showToast(okMsg, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menghapus voucher";
      showToast(msg, "error");
    } finally {
      setBusyRowId(null);
    }
  }

  async function copyCode(voucher: Voucher) {
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopiedId(voucher.id);
      showToast(`Kode voucher ${voucher.code} disalin.`, "success");
      setTimeout(() => {
        setCopiedId((cur) => (cur === voucher.id ? null : cur));
      }, 1500);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate}>
        <HigSettingsSection title="Buat Voucher Baru">
          <HigSettingsRow
            icon={<TicketPercent className="h-4 w-4" />}
            label="Kode Voucher"
            description="Huruf kapital & angka, mis. SNAP50 atau GRATIS"
            htmlFor="voucherCode"
          >
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Input
                id="voucherCode"
                required
                placeholder="SNAP50 / GRATIS"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full font-mono uppercase sm:w-48"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setCode(randomCode())}
                title="Buat kode acak"
                className="shrink-0"
              >
                <Shuffle className="h-4 w-4" />
                Acak
              </Button>
            </div>
          </HigSettingsRow>

          <HigSettingsRow
            label="Jenis Diskon"
            description="Pilih sesi gratis, potongan nominal, atau persen"
          >
            <HigSegmented
              ariaLabel="Jenis diskon"
              value={discountType}
              onChange={(val) => {
                setDiscountType(val);
                if (val === "percent") setDiscountValue("25");
                else if (val === "fixed") setDiscountValue("10000");
              }}
              options={[
                { value: "free", label: "Gratis" },
                { value: "fixed", label: "Potongan Rp" },
                { value: "percent", label: "Diskon %" },
              ]}
            />
          </HigSettingsRow>

          {discountType !== "free" && (
            <HigSettingsRow
              label={
                discountType === "percent"
                  ? "Persentase Diskon (%)"
                  : "Nominal Potongan (IDR)"
              }
              description={
                discountType === "percent"
                  ? "Antara 1 hingga 100%"
                  : "Minimal Rp 1.000"
              }
              htmlFor="voucherDiscountValue"
            >
              <Input
                id="voucherDiscountValue"
                type="number"
                required
                min={discountType === "percent" ? 1 : 1000}
                max={discountType === "percent" ? 100 : 100_000_000}
                placeholder={discountType === "percent" ? "25" : "10000"}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full tabular-nums sm:w-40"
              />
            </HigSettingsRow>
          )}

          <HigSettingsRow
            label="Kuota Pemakaian"
            description="Maksimal jumlah penggunaan kode voucher"
            htmlFor="voucherMaxUses"
          >
            <Input
              id="voucherMaxUses"
              type="number"
              required
              min={1}
              placeholder="1"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="w-full tabular-nums sm:w-32"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Target Perangkat"
            description="Berlaku untuk semua mesin atau satu mesin tertentu"
            htmlFor="voucherDeviceId"
          >
            <div className="relative w-full sm:w-56">
              <select
                id="voucherDeviceId"
                aria-label="Target perangkat voucher"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="h-12 w-full cursor-pointer appearance-none truncate rounded-[12px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Semua Mesin</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.device_name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </HigSettingsRow>

          <HigSettingsRow
            label="Tanggal Kedaluwarsa"
            description="Opsional — kosongkan jika tanpa batas waktu"
            htmlFor="voucherExpiresAt"
          >
            <Input
              id="voucherExpiresAt"
              type="date"
              aria-label="Tanggal kedaluwarsa"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full sm:w-48"
            />
          </HigSettingsRow>

          <HigSettingsRow stacked>
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                <TicketPercent className="h-4 w-4" />
                {busy ? "Menyimpan..." : "Buat Voucher"}
              </Button>
            </div>
          </HigSettingsRow>
        </HigSettingsSection>
      </form>

      <HigSettingsSection
        title="Daftar Voucher"
        footer="Pelanggan dapat memasukkan kode voucher di layar pembayaran QRIS kiosk."
      >
        {vouchers.length === 0 ? (
          <HigSettingsRow
            label="Belum ada kode voucher"
            description="Buat kode gratis atau diskon di atas untuk promosi event."
          />
        ) : (
          vouchers.map((v) => {
            const descParts: string[] = [];
            if (v.discount_type === "free") descParts.push("Gratis 100%");
            else if (v.discount_type === "fixed")
              descParts.push(`Diskon ${formatIdr(v.discount_value)}`);
            else descParts.push(`Diskon ${v.discount_value}%`);

            descParts.push(`Dipakai ${v.used_count}/${v.max_uses}`);
            if (v.device_id) {
              descParts.push(deviceNameById.get(v.device_id) ?? "Mesin tertentu");
            } else {
              descParts.push("Semua mesin");
            }
            if (v.expires_at) {
              descParts.push(
                `Exp ${new Date(v.expires_at).toLocaleDateString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}`
              );
            }

            return (
              <HigSettingsRow
                key={v.id}
                icon={<TicketPercent className="h-4 w-4" />}
                label={
                  <span className="inline-flex items-center gap-2 font-mono font-bold">
                    {v.code}
                    <button
                      type="button"
                      onClick={() => copyCode(v)}
                      aria-label={`Salin kode ${v.code}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      {copiedId === v.id ? (
                        <Check className="h-3.5 w-3.5 text-[hsl(var(--ok-fg))]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </span>
                }
                description={descParts.join(" · ")}
              >
                <div className="flex items-center gap-3">
                  <HigSwitch
                    checked={v.is_active}
                    disabled={busyRowId === v.id}
                    ariaLabel={`Aktifkan voucher ${v.code}`}
                    onChange={() => handleToggleActive(v)}
                  />
                  <Button
                    type="button"
                    variant="dangerOutline"
                    disabled={busyRowId === v.id}
                    onClick={() => handleDelete(v)}
                    className="h-10 rounded-[10px] px-3"
                  >
                    <Trash2 className="h-4 w-4" />
                    Hapus
                  </Button>
                </div>
              </HigSettingsRow>
            );
          })
        )}
      </HigSettingsSection>
    </div>
  );
}
