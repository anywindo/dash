-- Izinkan perintah jarak jauh test_camera pada device_commands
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
      'update_hardware_settings'
    )
  );
