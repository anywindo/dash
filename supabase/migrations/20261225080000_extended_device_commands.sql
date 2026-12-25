-- Perluas perintah jarak jauh kiosk (reload_ui, restart_app, reset_to_idle, test_print)
-- dan tambahkan kolom payload jsonb (mis. jumlah sesi gratis & catatan operator)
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
      'test_print'
    )
  );

ALTER TABLE public.device_commands
  ADD COLUMN IF NOT EXISTS payload jsonb NOT NULL DEFAULT '{}'::jsonb;
