export type TenantRole = "owner" | "admin";

export type LicenseStatus = "active" | "expired" | "suspended";

export type OperationMode = "paid" | "free_event";

export type CommandType =
  | "grant_free_session"
  | "force_logout"
  | "reload_ui"
  | "restart_app"
  | "reset_to_idle"
  | "test_print"
  | "test_camera"
  | "unlock_settings"
  | "update_hardware_settings"
  | "sync_local_templates";

export type VoucherDiscountType = "free" | "fixed" | "percent";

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
  alerts_enabled?: boolean;
  alert_webhook_url?: string | null;
  alert_telegram_chat_id?: string | null;
  alert_low_paper_threshold?: number;
  created_at: string;
  updated_at: string;
}

export interface TenantMember {
  tenant_id: string;
  user_id: string;
  role: TenantRole;
  created_at: string;
}

export interface DeviceCameraOption {
  deviceId: string;
  label: string;
}

export interface DevicePrinterOption {
  name: string;
  isDefault?: boolean;
}

export interface PrinterOptionChoice {
  value: string;
  label: string;
}

export interface PrinterDriverOption {
  key: string;
  label: string;
  defaultValue?: string;
  choices: PrinterOptionChoice[];
}

export interface DeviceCameraTestResult {
  ok: boolean;
  deviceLabel?: string;
  width?: number;
  height?: number;
  snapshotDataUrl?: string;
  error?: string;
  testedAt: string;
  commandId?: string;
}

export interface DeviceExportSettings {
  format: "png" | "jpeg";
  ppi: 150 | 300 | 600;
  colorMode: "rgb" | "cmyk";
  includeBleed: boolean;
  bleed: number;
  bleedColor: string;
}

export interface DeviceKioskOptions {
  kioskActive?: boolean;
  sessionDurationMinutes: number;
  maxPrintCopies: number;
  termsEnabled: boolean;
  termsTitle: string;
  customTermsMarkdown: string;
  disableLogin: boolean;
  disableEditing: boolean;
  disableLanguageSwitch: boolean;
  disableThemeSwitch: boolean;
  disableTutorial: boolean;
  disableCloudTemplates: boolean;
  disableCatalogFilters: boolean;
  disableTemplateSocial: boolean;
  allowBackToCatalog: boolean;
  disableCameraSelect: boolean;
  disableEffects: boolean;
  disableRetake: boolean;
  disableMirrorToggle: boolean;
  disableTimerControl: boolean;
  disableAutoMode: boolean;
  disablePrinting: boolean;
  disableQrShare: boolean;
  allowDirectDownload: boolean;
  disableLiveOutputs: boolean;
  disableBackToBooth: boolean;
}

export interface DeviceBrandingOptions {
  welcomeEnabled: boolean;
  welcomeTitle: string;
  welcomeSubtitle: string;
  welcomeButtonText: string;
  welcomeLogoUrl: string;
  welcomeBackgroundType: "color" | "image";
  welcomeBackgroundColor: string;
  welcomeBackgroundImage: string;
  welcomeAccentColor: string;
  welcomeTextColor: string;
  welcomeOverlayOpacity: number;
  mainUiBrandName: string;
  mainUiTheme: "inherit" | "light" | "dark";
  mainUiLogoUrl: string;
  mainUiAccentColor: string;
}

export interface DeviceLocalTemplateSummary {
  id: string;
  name: string;
  presetId: string;
  updatedAt: string | null;
  managedByDash: boolean;
  frameImageUrl?: string | null;
}

export interface DeviceHardwareConfig {
  cameras?: DeviceCameraOption[];
  cameraSettings?: {
    deviceId: string;
    deviceLabel: string;
  };
  cameraTest?: DeviceCameraTestResult | null;
  printers?: DevicePrinterOption[];
  printerSettings?: {
    enabled: boolean;
    deviceName: string;
    optionsByPrinter?: Record<string, Record<string, string>>;
  };
  printerOptionsByName?: Record<string, PrinterDriverOption[]>;
  exportSettings?: DeviceExportSettings;
  kioskOptions?: DeviceKioskOptions;
  brandingOptions?: DeviceBrandingOptions;
  localTemplates?: DeviceLocalTemplateSummary[];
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
  operation_mode?: OperationMode;
  price_override_idr?: number | null;
  reprint_price_override_idr?: number | null;
  operating_hours_enabled?: boolean;
  open_time?: string | null;
  close_time?: string | null;
  app_version?: string | null;
  os_platform?: string | null;
  disk_free_mb?: number | null;
  uptime_seconds?: number | null;
  printer_name?: string | null;
  hardware_config?: DeviceHardwareConfig | null;
  last_alert_at?: string | null;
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
  payload?: Record<string, unknown> | null;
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
  voucher_id?: string | null;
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

export interface Voucher {
  id: string;
  tenant_id: string;
  device_id: string | null;
  code: string;
  discount_type: VoucherDiscountType;
  discount_value: number;
  max_uses: number;
  used_count: number;
  is_active: boolean;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type DeviceUsageEventType =
  | "heartbeat"
  | "print"
  | "session"
  | "hardware_alert"
  | "mode_change"
  | "online"
  | "offline";

export interface DeviceUsageLog {
  id: string;
  tenant_id: string;
  device_id: string;
  event_type: DeviceUsageEventType;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SharedOutput {
  id: string;
  tenant_id: string;
  device_id: string | null;
  session_id: string;
  template_name: string;
  share_url: string;
  manifest_url: string | null;
  strip_url: string | null;
  live_video_url: string | null;
  live_reel_url: string | null;
  loop_gif_url: string | null;
  photo_urls: string[];
  r2_keys: string[];
  total_size_bytes: number;
  expires_at: string;
  created_at: string;
}

export interface TemplateSlot {
  id: string;
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
  rotation?: number;
  [key: string]: unknown;
}

export type TemplateSyncMode = "all" | "selected" | "none";

export interface TenantTemplate {
  id: string;
  tenant_id: string;
  created_by: string | null;
  name: string;
  description: string;
  preset_id: string;
  dpi: number;
  width: number;
  height: number;
  bleed: number;
  background_color: string;
  slots: TemplateSlot[];
  layers: Record<string, unknown>[];
  frame_image_url: string | null;
  tags: string[];
  theme: string;
  color_style: string;
  is_active: boolean;
  sync_mode: TemplateSyncMode;
  target_device_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface CloudTemplate {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  preset_id: string;
  dpi: number;
  width: number;
  height: number;
  slots: TemplateSlot[];
  frame_image_url: string | null;
  tags: string[] | null;
  theme: string | null;
  color_style: string | null;
  usage_count?: number;
  likes_count?: number;
  average_rating?: number | null;
  created_at: string;
  updated_at: string;
}
