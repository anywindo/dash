import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/legal";
import { DashboardNavShell } from "@/components/dashboard/nav-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }
  if (!hasCurrentLegalAcceptance(user.user_metadata)) {
    redirect("/legal/accept");
  }

  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) {
    redirect("/login");
  }

  return (
    <DashboardNavShell
      merchantName={ctx.tenant.merchant_name}
      activeTenantId={ctx.tenant.id}
      tenants={ctx.memberships.map((m) => ({
        id: m.tenant.id,
        name: m.tenant.merchant_name,
        role: m.role,
      }))}
    >
      {children}
    </DashboardNavShell>
  );
}
