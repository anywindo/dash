"use client";

import { useEffect, useState } from "react";
import type { PaymentEnvironment, Tenant } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  const [merchantName, setMerchantName] = useState(initialTenant.merchant_name);
  const [defaultPriceIdr, setDefaultPriceIdr] = useState(
    String(initialTenant.default_price_idr)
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

  async function copyWebhookUrl() {
    await navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Store className="h-4 w-4" />
            Merchant &amp; Harga Sesi
          </CardTitle>
          <CardDescription>
            Harga di bawah ini menjadi nominal resmi QRIS yang ditagihkan ke
            pelanggan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveTenant} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="merchantName">Nama Merchant</Label>
              <Input
                id="merchantName"
                required
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="defaultPriceIdr">Harga per Sesi (IDR)</Label>
                <Input
                  id="defaultPriceIdr"
                  type="number"
                  min={1000}
                  step={500}
                  required
                  value={defaultPriceIdr}
                  onChange={(e) => setDefaultPriceIdr(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qrisExpirySeconds">
                  Batas Waktu QRIS (detik)
                </Label>
                <Input
                  id="qrisExpirySeconds"
                  type="number"
                  min={60}
                  max={3600}
                  required
                  value={qrisExpirySeconds}
                  onChange={(e) => setQrisExpirySeconds(e.target.value)}
                />
              </div>
            </div>

            {tenantMsg && (
              <div
                className={
                  tenantMsg.type === "ok"
                    ? "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
                    : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                }
              >
                {tenantMsg.text}
              </div>
            )}

            <Button type="submit" disabled={savingTenant}>
              {savingTenant ? "Menyimpan..." : "Simpan Pengaturan Merchant"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" />
            Midtrans BYOK (QRIS Core API)
          </CardTitle>
          <CardDescription>
            Server Key dienkripsi AES-256-GCM di server dan bersifat write-only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePayment} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Environment Midtrans</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["sandbox", "production"] as const).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setEnvironment(env)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      environment === env
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-white text-foreground hover:bg-muted"
                    }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="merchantId">Merchant ID Midtrans (Opsional)</Label>
              <Input
                id="merchantId"
                placeholder="G123456789"
                value={merchantId}
                onChange={(e) => setMerchantId(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="serverKey">
                Server Key Midtrans{" "}
                {serverKeyHint && (
                  <span className="font-normal text-muted-foreground">
                    (Tersimpan: {serverKeyHint})
                  </span>
                )}
              </Label>
              <Input
                id="serverKey"
                type="password"
                autoComplete="off"
                placeholder={
                  serverKeyHint
                    ? "Kosongkan jika tidak ingin mengganti key"
                    : "SB-Mid-server-... atau Mid-server-..."
                }
                value={serverKey}
                onChange={(e) => setServerKey(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Aktifkan Pembayaran QRIS</p>
                <p className="text-xs text-muted-foreground">
                  Izinkan mesin kiosk membuat QRIS dinamis
                </p>
              </div>
              <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
            </div>

            {paymentMsg && (
              <div
                className={
                  paymentMsg.type === "ok"
                    ? "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
                    : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                }
              >
                {paymentMsg.text}
              </div>
            )}

            <Button type="submit" disabled={savingPayment}>
              {savingPayment ? "Mengenkripsi..." : "Simpan Konfigurasi Midtrans"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Webhook className="h-4 w-4" />
            Webhook Notification URL
          </CardTitle>
          <CardDescription>
            Tempel URL ini ke Dashboard Midtrans → Settings → Configuration →
            Payment Notification URL.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row">
          <Input readOnly value={webhookUrl} className="font-mono text-xs" />
          <Button
            type="button"
            variant="outline"
            onClick={copyWebhookUrl}
            className="shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Salin URL
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
