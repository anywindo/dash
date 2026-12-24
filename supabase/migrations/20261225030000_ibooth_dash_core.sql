-- Pastikan helper trigger updated_at tersedia (kompatibel dengan migrasi awal)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. public.tenants
CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  merchant_name text NOT NULL,
  default_price_idr integer NOT NULL DEFAULT 25000 CHECK (default_price_idr > 0),
  qris_expiry_seconds integer NOT NULL DEFAULT 300 CHECK (qris_expiry_seconds BETWEEN 60 AND 3600),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. public.tenant_members
CREATE TABLE public.tenant_members (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX tenant_members_user_id_idx ON public.tenant_members(user_id);

-- Helper RLS (SECURITY DEFINER agar bebas rekursi saat evaluasi policy)
CREATE OR REPLACE FUNCTION public.is_tenant_member(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_role(p_tenant_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members
    WHERE tenant_id = p_tenant_id
      AND user_id = auth.uid()
      AND role = ANY(p_roles)
  );
$$;

-- 3. public.kiosk_devices
CREATE TABLE public.kiosk_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  device_id text NOT NULL UNIQUE,
  device_name text NOT NULL DEFAULT 'iBooth Kiosk',
  license_status text NOT NULL DEFAULT 'active'
    CHECK (license_status IN ('active', 'expired', 'suspended')),
  license_expires_at timestamptz,
  maintenance_mode boolean NOT NULL DEFAULT false,
  maintenance_message text,
  camera_status text NOT NULL DEFAULT 'unknown',
  printer_status text NOT NULL DEFAULT 'unknown',
  print_count integer NOT NULL DEFAULT 0 CHECK (print_count >= 0),
  paper_capacity integer NOT NULL DEFAULT 0 CHECK (paper_capacity >= 0),
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kiosk_devices_tenant_id_idx ON public.kiosk_devices(tenant_id);

CREATE TRIGGER kiosk_devices_updated_at
  BEFORE UPDATE ON public.kiosk_devices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Cegah client mengubah kolom lisensi atau binding perangkat tanpa service_role
CREATE OR REPLACE FUNCTION public.protect_kiosk_device_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  jwt_role text := coalesce(
    auth.jwt() ->> 'role',
    current_setting('request.jwt.claim.role', true),
    ''
  );
BEGIN
  IF jwt_role <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
    IF NEW.license_status IS DISTINCT FROM OLD.license_status
       OR NEW.license_expires_at IS DISTINCT FROM OLD.license_expires_at
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.device_id IS DISTINCT FROM OLD.device_id THEN
      RAISE EXCEPTION 'Modifying license or device binding columns requires service_role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER kiosk_devices_protect_columns
  BEFORE UPDATE ON public.kiosk_devices
  FOR EACH ROW EXECUTE FUNCTION public.protect_kiosk_device_privileged_columns();

-- 4. public.device_commands
CREATE TABLE public.device_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.kiosk_devices(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  command_type text NOT NULL CHECK (command_type IN ('grant_free_session', 'force_logout')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'acknowledged', 'expired')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz
);

CREATE INDEX device_commands_device_pending_idx
  ON public.device_commands(device_id, status)
  WHERE status = 'pending';

-- 5. public.tenant_payment_configs (RLS terkunci penuh; hanya service_role)
CREATE TABLE public.tenant_payment_configs (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'midtrans' CHECK (provider IN ('midtrans')),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  merchant_id text,
  server_key_encrypted text NOT NULL,
  server_key_iv text NOT NULL,
  server_key_hint text NOT NULL,
  key_version integer NOT NULL DEFAULT 1,
  is_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER tenant_payment_configs_updated_at
  BEFORE UPDATE ON public.tenant_payment_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. public.transactions
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  device_id uuid REFERENCES public.kiosk_devices(id) ON DELETE SET NULL,
  order_id text NOT NULL UNIQUE,
  provider text NOT NULL DEFAULT 'midtrans' CHECK (provider IN ('midtrans')),
  provider_tx_id text,
  amount_idr integer NOT NULL CHECK (amount_idr > 0),
  qr_string text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'expired', 'failed', 'cancelled')),
  paid_at timestamptz,
  expires_at timestamptz NOT NULL,
  raw_webhook jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX transactions_tenant_created_idx ON public.transactions(tenant_id, created_at DESC);
CREATE INDEX transactions_tenant_status_idx ON public.transactions(tenant_id, status);

CREATE TRIGGER transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. public.webhook_events (Idempotency log; hanya service_role)
CREATE TABLE public.webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  event_key text NOT NULL UNIQUE,
  order_id text NOT NULL,
  payload jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX webhook_events_order_id_idx ON public.webhook_events(order_id);

-- ============================================================================
-- ENABLE RLS & POLICIES
-- ============================================================================
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kiosk_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_payment_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- tenants
CREATE POLICY tenants_member_select ON public.tenants
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(id));

CREATE POLICY tenants_admin_update ON public.tenants
  FOR UPDATE TO authenticated
  USING (public.has_tenant_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_tenant_role(id, ARRAY['owner', 'admin']));

-- tenant_members
CREATE POLICY tenant_members_select ON public.tenant_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_tenant_member(tenant_id));

CREATE POLICY tenant_members_owner_insert ON public.tenant_members
  FOR INSERT TO authenticated
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner']));

CREATE POLICY tenant_members_owner_update ON public.tenant_members
  FOR UPDATE TO authenticated
  USING (public.has_tenant_role(tenant_id, ARRAY['owner']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner']));

CREATE POLICY tenant_members_owner_delete ON public.tenant_members
  FOR DELETE TO authenticated
  USING (public.has_tenant_role(tenant_id, ARRAY['owner']));

-- kiosk_devices
CREATE POLICY kiosk_devices_member_select ON public.kiosk_devices
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

CREATE POLICY kiosk_devices_admin_update ON public.kiosk_devices
  FOR UPDATE TO authenticated
  USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'admin']));

CREATE POLICY kiosk_devices_admin_delete ON public.kiosk_devices
  FOR DELETE TO authenticated
  USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'admin']));

-- device_commands (SELECT untuk Realtime kiosk & dashboard; mutasi lewat API server)
CREATE POLICY device_commands_member_select ON public.device_commands
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

-- transactions (Hanya SELECT untuk anggota tenant; INSERT/UPDATE mutlak via server)
CREATE POLICY transactions_member_select ON public.transactions
  FOR SELECT TO authenticated
  USING (public.is_tenant_member(tenant_id));

-- Kunci privilege level tabel
REVOKE ALL ON public.tenant_payment_configs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.webhook_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.device_commands FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE ON public.tenants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_members TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.kiosk_devices TO authenticated;
GRANT SELECT ON public.device_commands TO authenticated;
GRANT SELECT ON public.transactions TO authenticated;

GRANT ALL ON public.tenants,
             public.tenant_members,
             public.kiosk_devices,
             public.device_commands,
             public.tenant_payment_configs,
             public.transactions,
             public.webhook_events TO service_role;

-- ============================================================================
-- REALTIME PUBLICATION
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.kiosk_devices,
  public.device_commands,
  public.transactions;
