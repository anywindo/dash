-- Tabel riwayat output foto bersama (shared booth outputs) di Cloudflare R2
CREATE TABLE IF NOT EXISTS public.shared_outputs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  device_id uuid REFERENCES public.kiosk_devices(id) ON DELETE SET NULL,
  session_id text NOT NULL,
  template_name text NOT NULL DEFAULT 'iBooth Photo',
  share_url text NOT NULL,
  manifest_url text,
  strip_url text,
  live_video_url text,
  live_reel_url text,
  loop_gif_url text,
  photo_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  r2_keys jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_size_bytes bigint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, session_id)
);

CREATE INDEX IF NOT EXISTS shared_outputs_tenant_created_idx
  ON public.shared_outputs(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS shared_outputs_device_created_idx
  ON public.shared_outputs(device_id, created_at DESC);

CREATE INDEX IF NOT EXISTS shared_outputs_tenant_expires_idx
  ON public.shared_outputs(tenant_id, expires_at DESC);

ALTER TABLE public.shared_outputs ENABLE ROW LEVEL SECURITY;

CREATE POLICY shared_outputs_member_select ON public.shared_outputs
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

REVOKE INSERT, UPDATE, DELETE ON public.shared_outputs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.shared_outputs TO authenticated;
GRANT ALL ON public.shared_outputs TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_outputs;
