-- Private per-tenant templates & remote kiosk sync command support
CREATE TABLE IF NOT EXISTS public.tenant_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL DEFAULT 'Untitled',
  description text NOT NULL DEFAULT '',
  preset_id text NOT NULL DEFAULT 'strip-51x152',
  dpi integer NOT NULL DEFAULT 300,
  width integer NOT NULL DEFAULT 602,
  height integer NOT NULL DEFAULT 1795,
  bleed integer NOT NULL DEFAULT 2,
  background_color text NOT NULL DEFAULT '#ffffff',
  slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  layers jsonb NOT NULL DEFAULT '[]'::jsonb,
  frame_image_url text,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  theme text NOT NULL DEFAULT 'General',
  color_style text NOT NULL DEFAULT 'Light',
  is_active boolean NOT NULL DEFAULT true,
  sync_mode text NOT NULL DEFAULT 'all' CHECK (sync_mode IN ('all', 'selected', 'none')),
  target_device_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenant_templates_tenant_idx
  ON public.tenant_templates(tenant_id, updated_at DESC);

ALTER TABLE public.tenant_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_templates_member_select ON public.tenant_templates;
CREATE POLICY tenant_templates_member_select ON public.tenant_templates
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = tenant_templates.tenant_id
        AND tm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tenant_templates_member_insert ON public.tenant_templates;
CREATE POLICY tenant_templates_member_insert ON public.tenant_templates
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = tenant_templates.tenant_id
        AND tm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tenant_templates_member_update ON public.tenant_templates;
CREATE POLICY tenant_templates_member_update ON public.tenant_templates
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = tenant_templates.tenant_id
        AND tm.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = tenant_templates.tenant_id
        AND tm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tenant_templates_member_delete ON public.tenant_templates;
CREATE POLICY tenant_templates_member_delete ON public.tenant_templates
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = tenant_templates.tenant_id
        AND tm.user_id = auth.uid()
    )
  );

DROP TRIGGER IF EXISTS tenant_templates_updated_at ON public.tenant_templates;
CREATE TRIGGER tenant_templates_updated_at
  BEFORE UPDATE ON public.tenant_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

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
      'test_camera',
      'unlock_settings',
      'update_hardware_settings',
      'sync_local_templates'
    )
  );
