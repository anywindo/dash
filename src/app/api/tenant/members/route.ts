import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantMember, TenantRole } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export interface TeamMemberView {
  userId: string;
  email: string;
  role: TenantRole;
  createdAt: string;
}

export async function GET() {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    const { data: rows, error } = await admin
      .from("tenant_members")
      .select("user_id, role, created_at")
      .eq("tenant_id", ctx.tenant.id)
      .order("created_at", { ascending: true })
      .returns<Pick<TenantMember, "user_id" | "role" | "created_at">[]>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const members: TeamMemberView[] = await Promise.all(
      (rows ?? []).map(async (row) => {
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

    return NextResponse.json({
      members,
      currentUserId: ctx.user.id,
      currentRole: ctx.role,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal memuat anggota tim",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (ctx.role !== "owner") {
      return NextResponse.json(
        { error: "Hanya owner yang dapat menambahkan anggota tim" },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      role?: TenantRole;
    };

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Format email tidak valid" },
        { status: 400 }
      );
    }

    const role: TenantRole = body.role === "owner" ? "owner" : "admin";
    const admin = createSupabaseAdminClient();

    const { data: listData, error: listErr } =
      await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });

    if (listErr) {
      return NextResponse.json({ error: listErr.message }, { status: 500 });
    }

    let targetUser = listData.users.find(
      (u) => u.email?.toLowerCase() === email
    );

    if (!targetUser) {
      const origin = new URL(request.url).origin;
      const { data: invited, error: inviteErr } =
        await admin.auth.admin.inviteUserByEmail(email, {
          redirectTo: `${origin}/auth/callback`,
        });
      if (inviteErr || !invited.user) {
        return NextResponse.json(
          {
            error:
              inviteErr?.message || "Gagal mengundang pengguna melalui email",
          },
          { status: 400 }
        );
      }
      targetUser = invited.user;
    }

    const { data: inserted, error: insertErr } = await admin
      .from("tenant_members")
      .insert({
        tenant_id: ctx.tenant.id,
        user_id: targetUser.id,
        role,
      })
      .select("user_id, role, created_at")
      .single<Pick<TenantMember, "user_id" | "role" | "created_at">>();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: "Pengguna sudah menjadi anggota tenant ini" },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        member: {
          userId: inserted.user_id,
          email: targetUser.email ?? email,
          role: inserted.role,
          createdAt: inserted.created_at,
        } satisfies TeamMemberView,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal menambahkan anggota tim",
      },
      { status: 500 }
    );
  }
}
