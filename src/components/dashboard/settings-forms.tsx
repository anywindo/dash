"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PaymentEnvironment, Tenant } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  HigSegmented,
  HigSettingsRow,
  HigSettingsSection,
  HigSwitch,
} from "@/components/ui/hig-settings";
import { Input } from "@/components/ui/input";
import { Check, Copy, KeyRound, Store, Webhook } from "lucide-react";

export function SettingsForms({
  initialTenant,
  initialPaymentConfig,
}: {
  initialTenant: Tenant;
  initialPaymentConfig: {
    environment: PaymentEnvironment;
    merchantId: string;
    serverKeyHint: string | null;
    isEnabled: boolean;
  };
}) {
  const router = useRouter();
  const [merchantName, setMerchantName] = useState(initialTenant.merchant_name);
  const [defaultPriceIdr, setDefaultPriceIdr] = useState(
    String(initialTenant.default_price_idr)
  );
  const [reprintPriceIdr, setReprintPriceIdr] = useState(
    initialTenant.reprint_price_idr != null
      ? String(initialTenant.reprint_price_idr)
      : ""
  );
  const [qrisExpirySeconds, setQrisExpirySeconds] = useState(
    String(initialTenant.qris_expiry_seconds)
  );
  const [savingTenant, setSavingTenant] = useState(false);
  const [tenantMsg, setTenantMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [environment, setEnvironment] = useState<PaymentEnvironment>(
    initialPaymentConfig.environment
  );
  const [merchantId, setMerchantId] = useState(initialPaymentConfig.merchantId);
  const [serverKey, setServerKey] = useState("");
  const [serverKeyHint, setServerKeyHint] = useState<string | null>(
    initialPaymentConfig.serverKeyHint
  );
  const [isEnabled, setIsEnabled] = useState(initialPaymentConfig.isEnabled);
  const [savingPayment, setSavingPayment] = useState(false);
  const [testingPayment, setTestingPayment] = useState(false);
  const [paymentMsg, setPaymentMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [webhookUrl, setWebhookUrl] = useState("/api/webhooks/midtrans");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setWebhookUrl(`${window.location.origin}/api/webhooks/midtrans`);
  }, []);

  async function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();
    setSavingTenant(true);
    setTenantMsg(null);
    try {
      const res = await fetch("/api/tenant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchantName,
          defaultPriceIdr: Number(defaultPriceIdr),
          reprintPriceIdr: reprintPriceIdr.trim()
            ? Number(reprintPriceIdr)
            : null,
          qrisExpirySeconds: Number(qrisExpirySeconds),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan pengaturan merchant");
      }
      setTenantMsg({
        type: "ok",
        text: "Pengaturan merchant & harga berhasil disimpan.",
      });
      router.refresh();
    } catch (err) {
      setTenantMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan",
      });
    } finally {
      setSavingTenant(false);
    }
  }

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault();
    setSavingPayment(true);
    setPaymentMsg(null);
    try {
      const res = await fetch("/api/tenant/payment-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          environment,
          merchantId,
          serverKey,
          isEnabled,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        config?: { serverKeyHint?: string };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan konfigurasi Midtrans");
      }
      if (json.config?.serverKeyHint) {
        setServerKeyHint(json.config.serverKeyHint);
      }
      setServerKey("");
      setPaymentMsg({
        type: "ok",
        text: "Konfigurasi Midtrans berhasil dienkripsi dan disimpan.",
      });
    } catch (err) {
      setPaymentMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan",
      });
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleTestPayment() {
    setTestingPayment(true);
    setPaymentMsg(null);
    try {
      const res = await fetch("/api/tenant/payment-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          environment,
          serverKey,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(
          json.message || json.error || "Koneksi Midtrans gagal diverifikasi"
        );
      }
      setPaymentMsg({
        type: "ok",
        text: json.message || "Koneksi Midtrans valid.",
      });
    } catch (err) {
      setPaymentMsg({
        type: "err",
        text:
          err instanceof Error ? err.message : "Gagal menguji koneksi Midtrans",
      });
    } finally {
      setTestingPayment(false);
    }
  }

  async function copyWebhookUrl() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable or blocked by browser permissions
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveTenant}>
        <HigSettingsSection
          title="Merchant & Harga Sesi"
          footer="Harga di atas menjadi nominal resmi yang ditagihkan ke pelanggan."
        >
          <HigSettingsRow
            icon={<Store className="h-4 w-4" />}
            label="Nama Merchant"
            htmlFor="merchantName"
          >
            <Input
              id="merchantName"
              required
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              className="w-full sm:w-64"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Harga per Sesi (IDR)"
            description="Minimal Rp 1.000, kelipatan Rp 500"
            htmlFor="defaultPriceIdr"
          >
            <Input
              id="defaultPriceIdr"
              type="number"
              min={1000}
              step={500}
              required
              value={defaultPriceIdr}
              onChange={(e) => setDefaultPriceIdr(e.target.value)}
              className="w-full tabular-nums sm:w-40"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Harga Cetak Ulang (IDR)"
            description="Opsional — kosongkan untuk ikut pengaturan kiosk"
            htmlFor="reprintPriceIdr"
          >
            <Input
              id="reprintPriceIdr"
              type="number"
              min={1000}
              step={500}
              placeholder="Contoh: 10000"
              value={reprintPriceIdr}
              onChange={(e) => setReprintPriceIdr(e.target.value)}
              className="w-full tabular-nums sm:w-40"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Batas Waktu Pembayaran (detik)"
            description="Antara 60 hingga 3600 detik"
            htmlFor="qrisExpirySeconds"
          >
            <Input
              id="qrisExpirySeconds"
              type="number"
              min={60}
              max={3600}
              required
              value={qrisExpirySeconds}
              onChange={(e) => setQrisExpirySeconds(e.target.value)}
              className="w-full tabular-nums sm:w-40"
            />
          </HigSettingsRow>

          <HigSettingsRow stacked>
            {tenantMsg && (
              <div
                className={
                  tenantMsg.type === "ok"
                    ? "alert alert-ok text-xs"
                    : "alert alert-error text-xs"
                }
              >
                {tenantMsg.text}
              </div>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={savingTenant}>
                {savingTenant ? "Menyimpan..." : "Simpan Pengaturan Merchant"}
              </Button>
            </div>
          </HigSettingsRow>
        </HigSettingsSection>
      </form>

      <form onSubmit={handleSavePayment}>
        <HigSettingsSection
          title="Midtrans BYOK (Core API)"
          footer="Server Key dienkripsi AES-256-GCM di server dan bersifat write-only."
        >
          <HigSettingsRow
            icon={<KeyRound className="h-4 w-4" />}
            label="Environment Midtrans"
          >
            <HigSegmented
              ariaLabel="Environment Midtrans"
              value={environment}
              onChange={setEnvironment}
              options={[
                { value: "sandbox", label: "Sandbox" },
                { value: "production", label: "Production" },
              ]}
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Merchant ID Midtrans"
            description="Opsional"
            htmlFor="merchantId"
          >
            <Input
              id="merchantId"
              placeholder="G123456789"
              value={merchantId}
              onChange={(e) => setMerchantId(e.target.value)}
              className="w-full sm:w-64"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Server Key Midtrans"
            description={
              serverKeyHint
                ? `Tersimpan: ${serverKeyHint} — kosongkan jika tidak ingin mengganti`
                : "SB-Mid-server-... atau Mid-server-..."
            }
            htmlFor="serverKey"
          >
            <Input
              id="serverKey"
              type="password"
              autoComplete="off"
              placeholder={
                serverKeyHint
                  ? "Kosongkan jika tetap"
                  : "SB-Mid-server-... / Mid-server-..."
              }
              value={serverKey}
              onChange={(e) => setServerKey(e.target.value)}
              className="w-full sm:w-64"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Aktifkan Pembayaran"
            description="Izinkan mesin kiosk memproses pembayaran dinamis"
          >
            <HigSwitch
              checked={isEnabled}
              onChange={setIsEnabled}
              ariaLabel="Aktifkan Pembayaran"
            />
          </HigSettingsRow>

          <HigSettingsRow stacked>
            {paymentMsg && (
              <div
                className={
                  paymentMsg.type === "ok"
                    ? "alert alert-ok text-xs"
                    : "alert alert-error text-xs"
                }
              >
                {paymentMsg.text}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={testingPayment || savingPayment}
                onClick={handleTestPayment}
              >
                {testingPayment ? "Menguji..." : "Test Koneksi"}
              </Button>
              <Button type="submit" disabled={savingPayment || testingPayment}>
                {savingPayment
                  ? "Mengenkripsi..."
                  : "Simpan Konfigurasi Midtrans"}
              </Button>
            </div>
          </HigSettingsRow>
        </HigSettingsSection>
      </form>

      <HigSettingsSection
        title="Webhook Notification URL"
        footer="Tempel URL ini ke Dashboard Midtrans → Settings → Configuration → Payment Notification URL."
      >
        <HigSettingsRow
          icon={<Webhook className="h-4 w-4" />}
          label="Payment Notification URL"
          stacked
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input readOnly value={webhookUrl} className="font-mono text-xs" />
            <Button
              type="button"
              variant="outline"
              onClick={copyWebhookUrl}
              className="shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[hsl(var(--ok-fg))]" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Salin URL
                </>
              )}
            </Button>
          </div>
        </HigSettingsRow>
      </HigSettingsSection>
    </div>
  );
}
