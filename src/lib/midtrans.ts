import crypto from "node:crypto";
import type { PaymentEnvironment, TransactionStatus } from "@/types/database";

export interface MidtransChargeResult {
  orderId: string;
  providerTxId: string | null;
  qrString: string;
  qrImageUrl: string | null;
  expiresAt: string;
}

export function generateOrderId(tenantId: string): string {
  const tenantShort = tenantId.replace(/-/g, "").slice(0, 6).toUpperCase();
  const epochSec = Math.floor(Date.now() / 1000);
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `IB-${tenantShort}-${epochSec}-${rand}`;
}

export function formatWibOrderTime(date: Date = new Date()): string {
  const wibDate = new Date(date.getTime() + 7 * 3600 * 1000);
  const iso = wibDate.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} +0700`;
}

function parseMidtransWibExpiry(
  expiryTime: unknown,
  fallbackDate: Date
): string {
  if (typeof expiryTime === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(expiryTime.trim())) {
    const parsed = new Date(`${expiryTime.trim().replace(" ", "T")}+07:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return fallbackDate.toISOString();
}

export async function chargeMidtransQris(params: {
  serverKey: string;
  environment: PaymentEnvironment;
  orderId: string;
  amountIdr: number;
  expirySeconds: number;
  merchantName: string;
  itemId?: string;
  itemName?: string;
}): Promise<MidtransChargeResult> {
  const baseUrl =
    params.environment === "production"
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";

  const now = new Date();
  const fallbackExpiry = new Date(now.getTime() + params.expirySeconds * 1000);
  const expiryMinutes = Math.max(1, Math.round(params.expirySeconds / 60));

  const authHeader = Buffer.from(`${params.serverKey}:`, "utf8").toString(
    "base64"
  );

  const response = await fetch(`${baseUrl}/v2/charge`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Basic ${authHeader}`,
    },
    body: JSON.stringify({
      payment_type: "qris",
      transaction_details: {
        order_id: params.orderId,
        gross_amount: params.amountIdr,
      },
      item_details: [
        {
          id: params.itemId ?? "photobooth-session",
          price: params.amountIdr,
          quantity: 1,
          name:
            params.itemName ??
            `Sesi Photobooth (${params.merchantName.slice(0, 28)})`,
        },
      ],
      custom_expiry: {
        order_time: formatWibOrderTime(now),
        expiry_duration: expiryMinutes,
        unit: "minute",
      },
    }),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as {
    status_code?: string;
    status_message?: string;
    transaction_id?: string;
    qr_string?: string;
    expiry_time?: string;
    actions?: Array<{ name?: string; url?: string }>;
  };

  if (!response.ok || String(data.status_code) !== "201") {
    throw new Error(
      data.status_message || `Midtrans QRIS charge failed (${response.status})`
    );
  }

  const qrImageUrl =
    data.actions?.find((a) => a.name === "generate-qr-code")?.url ?? null;
  const qrString =
    typeof data.qr_string === "string" && data.qr_string.length > 0
      ? data.qr_string
      : "";

  if (!qrString) {
    throw new Error("Midtrans response did not include qr_string");
  }

  return {
    orderId: params.orderId,
    providerTxId: data.transaction_id ?? null,
    qrString,
    qrImageUrl,
    expiresAt: parseMidtransWibExpiry(data.expiry_time, fallbackExpiry),
  };
}

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string | null
): TransactionStatus | null {
  const txStatus = transactionStatus.trim().toLowerCase();
  const fraud = fraudStatus ? fraudStatus.trim().toLowerCase() : null;

  switch (txStatus) {
    case "settlement":
      return fraud && fraud !== "accept" ? "failed" : "paid";
    case "capture":
      if (fraud === "accept") return "paid";
      if (fraud === "challenge") return "pending";
      return "failed";
    case "pending":
      return "pending";
    case "expire":
      return "expired";
    case "cancel":
      return "cancelled";
    case "deny":
    case "failure":
      return "failed";
    default:
      return null;
  }
}

export interface MidtransStatusResult {
  statusCode: string;
  transactionStatus: string;
  fraudStatus: string | null;
  grossAmountRaw: string;
  providerTxId: string | null;
  raw: Record<string, unknown>;
}

export async function fetchMidtransTransactionStatus(params: {
  serverKey: string;
  environment: PaymentEnvironment;
  orderId: string;
}): Promise<MidtransStatusResult | null> {
  const baseUrl =
    params.environment === "production"
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";

  const authHeader = Buffer.from(`${params.serverKey}:`, "utf8").toString(
    "base64"
  );

  try {
    const response = await fetch(
      `${baseUrl}/v2/${encodeURIComponent(params.orderId)}/status`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        cache: "no-store",
      }
    );

    const data = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!response.ok || !data || String(data.status_code ?? "") === "404") {
      return null;
    }

    const transactionStatus =
      typeof data.transaction_status === "string"
        ? data.transaction_status.trim()
        : "";
    if (!transactionStatus) return null;

    return {
      statusCode: String(data.status_code ?? ""),
      transactionStatus,
      fraudStatus:
        typeof data.fraud_status === "string" ? data.fraud_status.trim() : null,
      grossAmountRaw: String(data.gross_amount ?? ""),
      providerTxId:
        typeof data.transaction_id === "string"
          ? data.transaction_id.trim()
          : null,
      raw: data,
    };
  } catch {
    return null;
  }
}

export function validateMidtransServerKey(
  serverKey: string,
  environment: PaymentEnvironment
): string | null {
  const trimmed = serverKey.trim();
  if (!trimmed || trimmed.length < 12 || /\s/.test(trimmed)) {
    return "Format Server Key Midtrans tidak valid";
  }
  if (trimmed.includes("-client-")) {
    return "Masukkan Server Key Midtrans, bukan Client Key";
  }
  if (environment === "sandbox" && !trimmed.startsWith("SB-Mid-server-")) {
    return "Server Key Sandbox harus diawali dengan SB-Mid-server-";
  }
  if (environment === "production" && !trimmed.startsWith("Mid-server-")) {
    return "Server Key Production harus diawali dengan Mid-server-";
  }
  return null;
}

export async function testMidtransConnection(params: {
  serverKey: string;
  environment: PaymentEnvironment;
}): Promise<{ ok: boolean; statusCode: number; message: string }> {
  const baseUrl =
    params.environment === "production"
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com";

  const authHeader = Buffer.from(`${params.serverKey.trim()}:`, "utf8").toString(
    "base64"
  );

  try {
    const response = await fetch(
      `${baseUrl}/v2/ibooth-conn-test-${Date.now()}/status`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        cache: "no-store",
      }
    );

    const data = (await response.json().catch(() => null)) as {
      status_code?: string;
      status_message?: string;
    } | null;

    if (response.status === 401 || String(data?.status_code ?? "") === "401") {
      return {
        ok: false,
        statusCode: 401,
        message:
          "Server Key ditolak oleh Midtrans (401 Unauthorized). Periksa kembali key dan environment.",
      };
    }

    if (
      response.status === 404 ||
      String(data?.status_code ?? "") === "404" ||
      response.ok
    ) {
      return {
        ok: true,
        statusCode: response.status,
        message: "Koneksi Midtrans valid — Server Key diterima.",
      };
    }

    return {
      ok: false,
      statusCode: response.status,
      message:
        data?.status_message ||
        `Midtrans merespons dengan status ${response.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      message:
        err instanceof Error
          ? `Gagal menghubungi Midtrans: ${err.message}`
          : "Gagal menghubungi server Midtrans",
    };
  }
}
