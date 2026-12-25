import { redirect } from "next/navigation";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantMember } from "@/types/database";
import {
  TeamManager,
  type TeamMemberItem,
} from "@/components/dashboard/team-manager";
import {
  HigSettingsHeader,
  HigSettingsPane,
} from "@/components/ui/hig-settings";

export const dynamic = "force-dynamic";

export default async function SettingsTeamPage() {
  const ctx = await getDashboardContext({ autoProvision: true });
  if (!ctx) redirect("/login");

  const admin = createSupabaseAdminClient();
  const { data: memberRows } = await admin
    .from("tenant_members")
    .select("user_id, role, created_at")
    .eq("tenant_id", ctx.tenant.id)
    .order("created_at", { ascending: true })
    .returns<Pick<TenantMember, "user_id" | "role" | "created_at">[]>();

  const initialMembers: TeamMemberItem[] = await Promise.all(
    (memberRows ?? []).map(async (row) => {
      const { data } = await admin.auth.admin
        .getUserById(row.user_id)
        .catch(() => ({ data: { user: null } }));
      return {
        userId: row.user_id,
        email: data?.user?.email ?? row.user_id,
        role: row.role,
        createdAt: row.created_at,
      };
    })
  );

  return (
    <HigSettingsPane>
      <HigSettingsHeader
        title="Tim & Akses"
        subtitle="Undang staf admin atau kelola akses pemilik untuk tenant ini."
      />

      <TeamManager
        key={`team-${ctx.tenant.id}`}
        initialMembers={initialMembers}
        currentUserId={ctx.user.id}
        currentRole={ctx.role}
      />
    </HigSettingsPane>
  );
}
