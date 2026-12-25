-- Keamanan lapangan (remote unlock_settings) & promo kode voucher per tenant/mesin
ALTER TABLE public.device_commands
  DROP CONSTRAINT IF EXISTS device_commands_command_type_check;

ALTER TABLE public.device_commands
  ADD CONSTRAINT device_commands_command_type_check
  CHECK (
    command_type IN (
      'grant_free_session',
      'force_logout',
      'reload_ui',
      'restart_app',
      'reset_to_idle',
      'test_print',
      'unlock_settings'
    )
  );

CREATE TABLE IF NOT EXISTS public.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  device_id uuid REFERENCES public.kiosk_devices(id) ON DELETE SET NULL,
  code text NOT NULL,
  discount_type text NOT NULL CHECK (discount_type IN ('free', 'fixed', 'percent')),
  discount_value integer NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS vouchers_tenant_code_idx ON public.vouchers(tenant_id, code);

CREATE TRIGGER vouchers_updated_at
  BEFORE UPDATE ON public.vouchers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;

CREATE POLICY vouchers_member_select ON public.vouchers
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

REVOKE INSERT, UPDATE, DELETE ON public.vouchers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vouchers TO authenticated;
GRANT ALL ON public.vouchers TO service_role;
