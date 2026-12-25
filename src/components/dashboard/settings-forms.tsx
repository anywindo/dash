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
import { showToast } from "@/components/ui/toast";
import { Bell, Check, Copy, KeyRound, Store, Webhook } from "lucide-react";

export function MerchantSettingsForm({
  initialTenant,
}: {
  initialTenant: Tenant;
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

  async function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();
    setSavingTenant(true);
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
      const okMsg = "Pengaturan merchant & harga berhasil disimpan.";
      showToast(okMsg, "success");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan";
      showToast(msg, "error");
    } finally {
      setSavingTenant(false);
    }
  }

  return (
    <form onSubmit={handleSaveTenant}>
      <HigSettingsSection
        title="Merchant & Harga Sesi"
        footer="Harga di atas menjadi nominal resmi yang ditagihkan ke pelanggan (kecuali mesin memiliki harga khusus)."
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
          <div className="flex justify-end">
            <Button type="submit" disabled={savingTenant}>
              {savingTenant ? "Menyimpan..." : "Simpan Pengaturan Merchant"}
            </Button>
          </div>
        </HigSettingsRow>
      </HigSettingsSection>
    </form>
  );
}

export function MidtransSettingsForm({
  initialPaymentConfig,
  canManagePayment = true,
}: {
  initialPaymentConfig: {
    environment: PaymentEnvironment;
    merchantId: string;
    serverKeyHint: string | null;
    isEnabled: boolean;
  };
  canManagePayment?: boolean;
}) {
  const [environment, setEnvironment] = useState<PaymentEnvironment>(
    initialPaymentConfig.environment
  );
  const [merchantId, setMerchantId] = useState(initialPaymentConfig.merchantId);
  const [serverKey, setServerKey] = useState("");
  const [serverKeyHint, setServerKeyHint] = useState<string | null>(
    initialPaymentConfig.serverKeyHint
  );
  const [isEnabled, setIsEnabled] = useState(initialPaymentConfig.isEnabled);
  const [accountPassword, setAccountPassword] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [testingPayment, setTestingPayment] = useState(false);

  const [webhookUrl, setWebhookUrl] = useState("/api/webhooks/midtrans");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setWebhookUrl(`${window.location.origin}/api/webhooks/midtrans`);
  }, []);

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!canManagePayment) return;
    if (!accountPassword) {
      showToast("Masukkan password akun Anda untuk konfirmasi.", "error");
      return;
    }
    setSavingPayment(true);
    try {
      const res = await fetch("/api/tenant/payment-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          environment,
          merchantId,
          serverKey,
          isEnabled,
          password: accountPassword,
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
      setAccountPassword("");
      const okMsg = "Konfigurasi Midtrans berhasil dienkripsi dan disimpan.";
      showToast(okMsg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan";
      showToast(msg, "error");
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleTestPayment() {
    setTestingPayment(true);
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
      const okMsg = json.message || "Koneksi Midtrans valid.";
      showToast(okMsg, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menguji koneksi Midtrans";
      showToast(msg, "error");
    } finally {
      setTestingPayment(false);
    }
  }

  async function copyWebhookUrl() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      showToast("Webhook URL disalin ke clipboard.", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="space-y-6">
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
              disabled={!canManagePayment}
              ariaLabel="Aktifkan Pembayaran"
            />
          </HigSettingsRow>

          <HigSettingsRow
            label="Konfirmasi Password Akun"
            description={
              canManagePayment
                ? "Wajib diisi setiap kali menyimpan perubahan kredensial Midtrans"
                : "Hanya owner tenant yang dapat mengubah kredensial Midtrans"
            }
            htmlFor="paymentAccountPassword"
          >
            <Input
              id="paymentAccountPassword"
              type="password"
              autoComplete="current-password"
              placeholder="Password akun owner"
              disabled={!canManagePayment}
              value={accountPassword}
              onChange={(e) => setAccountPassword(e.target.value)}
              className="w-full sm:w-64"
            />
          </HigSettingsRow>

          <HigSettingsRow stacked>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!canManagePayment || testingPayment || savingPayment}
                onClick={handleTestPayment}
              >
                {testingPayment ? "Menguji..." : "Test Koneksi"}
              </Button>
              <Button
                type="submit"
                disabled={!canManagePayment || savingPayment || testingPayment}
              >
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

export function AlertSettingsForm({
  initialTenant,
}: {
  initialTenant: Tenant;
}) {
  const [alertsEnabled, setAlertsEnabled] = useState(
    Boolean(initialTenant.alerts_enabled)
  );
  const [alertWebhookUrl, setAlertWebhookUrl] = useState(
    initialTenant.alert_webhook_url ?? ""
  );
  const [alertTelegramChatId, setAlertTelegramChatId] = useState(
    initialTenant.alert_telegram_chat_id ?? ""
  );
  const [alertLowPaperThreshold, setAlertLowPaperThreshold] = useState(
    String(initialTenant.alert_low_paper_threshold ?? 15)
  );
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [testingAlerts, setTestingAlerts] = useState(false);

  async function handleSaveAlerts(e: React.FormEvent) {
    e.preventDefault();
    setSavingAlerts(true);
    try {
      const res = await fetch("/api/tenant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchantName: initialTenant.merchant_name,
          defaultPriceIdr: initialTenant.default_price_idr,
          qrisExpirySeconds: initialTenant.qris_expiry_seconds,
          alertsEnabled,
          alertWebhookUrl: alertWebhookUrl.trim() || null,
          alertTelegramChatId: alertTelegramChatId.trim() || null,
          alertLowPaperThreshold: Number(alertLowPaperThreshold) || 15,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan pengaturan alert");
      }
      const okMsg = "Pengaturan notifikasi proaktif berhasil disimpan.";
      showToast(okMsg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan";
      showToast(msg, "error");
    } finally {
      setSavingAlerts(false);
    }
  }

  async function handleTestAlert() {
    setTestingAlerts(true);
    try {
      const res = await fetch("/api/tenant/alerts/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertWebhookUrl,
          alertTelegramChatId,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal mengirim notifikasi uji");
      }
      const okMsg = json.message || "Notifikasi uji berhasil dikirim.";
      showToast(okMsg, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengirim notifikasi uji";
      showToast(msg, "error");
    } finally {
      setTestingAlerts(false);
    }
  }

  return (
    <form onSubmit={handleSaveAlerts}>
      <HigSettingsSection
        title="Notifikasi & Alert Proaktif"
        footer="Kirim peringatan otomatis saat kamera/printer bermasalah, kertas menipis, atau disk hampir penuh (cooldown 15 menit per mesin)."
      >
        <HigSettingsRow
          icon={<Bell className="h-4 w-4" />}
          label="Aktifkan Notifikasi Proaktif"
          description="Kirim alert otomatis melalui webhook Telegram / Discord / Slack"
        >
          <HigSwitch
            checked={alertsEnabled}
            onChange={setAlertsEnabled}
            ariaLabel="Aktifkan Notifikasi Proaktif"
          />
        </HigSettingsRow>

        <HigSettingsRow
          label="Webhook URL Alert"
          description="Telegram Bot API, Discord, Slack, atau webhook kustom"
          htmlFor="alertWebhookUrl"
        >
          <Input
            id="alertWebhookUrl"
            type="url"
            placeholder="https://api.telegram.org/bot.../sendMessage"
            value={alertWebhookUrl}
            onChange={(e) => setAlertWebhookUrl(e.target.value)}
            className="w-full sm:w-72"
          />
        </HigSettingsRow>

        <HigSettingsRow
          label="Telegram Chat ID"
          description="Opsional — diisi jika memakai Telegram Bot API"
          htmlFor="alertTelegramChatId"
        >
          <Input
            id="alertTelegramChatId"
            placeholder="-1001234567890"
            value={alertTelegramChatId}
            onChange={(e) => setAlertTelegramChatId(e.target.value)}
            className="w-full sm:w-48"
          />
        </HigSettingsRow>

        <HigSettingsRow
          label="Batas Kertas Menipis (lembar)"
          description="Antara 1 hingga 500 lembar"
          htmlFor="alertLowPaperThreshold"
        >
          <Input
            id="alertLowPaperThreshold"
            type="number"
            min={1}
            max={500}
            value={alertLowPaperThreshold}
            onChange={(e) => setAlertLowPaperThreshold(e.target.value)}
            className="w-full tabular-nums sm:w-32"
          />
        </HigSettingsRow>

        <HigSettingsRow stacked>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={testingAlerts || savingAlerts}
              onClick={handleTestAlert}
            >
              {testingAlerts ? "Mengirim..." : "Test Notifikasi"}
            </Button>
            <Button type="submit" disabled={savingAlerts || testingAlerts}>
              {savingAlerts ? "Menyimpan..." : "Simpan Pengaturan Alert"}
            </Button>
          </div>
        </HigSettingsRow>
      </HigSettingsSection>
    </form>
  );
}
