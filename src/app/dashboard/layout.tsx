import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { DashboardNavShell } from "@/components/dashboard/nav-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) {
    redirect("/login");
  }

  return (
    <DashboardNavShell merchantName={ctx.tenant.merchant_name}>
      {children}
    </DashboardNavShell>
  );
}
