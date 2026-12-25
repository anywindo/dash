-- Pengaturan operasional per mesin kiosk (mode event/gratis, harga khusus, & jam operasional)
ALTER TABLE public.kiosk_devices
  ADD COLUMN IF NOT EXISTS operation_mode text NOT NULL DEFAULT 'paid'
    CHECK (operation_mode IN ('paid', 'free_event')),
  ADD COLUMN IF NOT EXISTS price_override_idr integer
    CHECK (price_override_idr IS NULL OR price_override_idr >= 1000),
  ADD COLUMN IF NOT EXISTS reprint_price_override_idr integer
    CHECK (reprint_price_override_idr IS NULL OR reprint_price_override_idr >= 1000),
  ADD COLUMN IF NOT EXISTS operating_hours_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS open_time text
    CHECK (open_time IS NULL OR open_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD COLUMN IF NOT EXISTS close_time text
    CHECK (close_time IS NULL OR close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
