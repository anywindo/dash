-- Tabel log penggunaan mesin kiosk (heartbeat berkala, cetak, online/offline, perubahan mode, alert)
CREATE TABLE IF NOT EXISTS public.device_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  device_id uuid NOT NULL REFERENCES public.kiosk_devices(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN (
      'heartbeat',
      'print',
      'session',
      'hardware_alert',
      'mode_change',
      'online',
      'offline'
    )
  ),
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS device_usage_logs_tenant_created_idx
  ON public.device_usage_logs(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS device_usage_logs_device_created_idx
  ON public.device_usage_logs(device_id, created_at DESC);

ALTER TABLE public.device_usage_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY device_usage_logs_member_select ON public.device_usage_logs
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

REVOKE INSERT, UPDATE, DELETE ON public.device_usage_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.device_usage_logs TO authenticated;
GRANT ALL ON public.device_usage_logs TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.device_usage_logs;
