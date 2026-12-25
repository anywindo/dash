-- Telemetri sistem kiosk (versi app, OS, disk, uptime, nama printer) & pengaturan alert proaktif
ALTER TABLE public.kiosk_devices
  ADD COLUMN IF NOT EXISTS app_version text,
  ADD COLUMN IF NOT EXISTS os_platform text,
  ADD COLUMN IF NOT EXISTS disk_free_mb integer CHECK (disk_free_mb IS NULL OR disk_free_mb >= 0),
  ADD COLUMN IF NOT EXISTS uptime_seconds integer CHECK (uptime_seconds IS NULL OR uptime_seconds >= 0),
  ADD COLUMN IF NOT EXISTS printer_name text,
  ADD COLUMN IF NOT EXISTS last_alert_at timestamptz;

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS alerts_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS alert_webhook_url text,
  ADD COLUMN IF NOT EXISTS alert_telegram_chat_id text,
  ADD COLUMN IF NOT EXISTS alert_low_paper_threshold integer NOT NULL DEFAULT 15
    CHECK (alert_low_paper_threshold BETWEEN 1 AND 500);
