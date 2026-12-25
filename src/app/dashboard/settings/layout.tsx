import { SettingsMobileTabs } from "@/components/dashboard/settings-mobile-tabs";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <SettingsMobileTabs />
      {children}
    </div>
  );
}
