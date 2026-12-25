export type TenantRole = "owner" | "admin";

export type LicenseStatus = "active" | "expired" | "suspended";

export type CommandType = "grant_free_session" | "force_logout";

export type CommandStatus = "pending" | "acknowledged" | "expired";

export type PaymentEnvironment = "sandbox" | "production";

export type TransactionStatus =
  | "pending"
  | "paid"
  | "expired"
  | "failed"
  | "cancelled";

export type TransactionType = "session" | "reprint";

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  merchant_name: string;
  default_price_idr: number;
  reprint_price_idr?: number | null;
  qris_expiry_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface TenantMember {
  tenant_id: string;
  user_id: string;
  role: TenantRole;
  created_at: string;
}

export interface KioskDevice {
  id: string;
  tenant_id: string;
  device_id: string;
  device_name: string;
  license_status: LicenseStatus;
  license_expires_at: string | null;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  camera_status: string;
  printer_status: string;
  print_count: number;
  paper_capacity: number;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeviceCommand {
  id: string;
  device_id: string;
  tenant_id: string;
  command_type: CommandType;
  status: CommandStatus;
  created_by: string | null;
  created_at: string;
  acknowledged_at: string | null;
}

export interface TenantPaymentConfig {
  tenant_id: string;
  provider: "midtrans";
  environment: PaymentEnvironment;
  merchant_id: string | null;
  server_key_encrypted: string;
  server_key_iv: string;
  server_key_hint: string;
  key_version: number;
  is_enabled: boolean;
  updated_at: string;
}

export interface Transaction {
  id: string;
  tenant_id: string;
  device_id: string | null;
  order_id: string;
  provider: "midtrans";
  transaction_type: TransactionType;
  provider_tx_id: string | null;
  amount_idr: number;
  qr_string: string | null;
  status: TransactionStatus;
  paid_at: string | null;
  expires_at: string;
  raw_webhook: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface WebhookEvent {
  id: string;
  provider: string;
  event_key: string;
  order_id: string;
  payload: Record<string, unknown>;
  processed_at: string;
}
