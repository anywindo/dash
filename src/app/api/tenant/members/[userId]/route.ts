import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (ctx.role !== "owner") {
      return NextResponse.json(
        { error: "Hanya owner yang dapat menghapus anggota tim" },
        { status: 403 }
      );
    }

    const { userId } = await context.params;
    if (userId === ctx.user.id) {
      return NextResponse.json(
        { error: "Tidak dapat menghapus akun sendiri" },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: target } = await admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", ctx.tenant.id)
      .eq("user_id", userId)
      .maybeSingle<{ role: string }>();

    if (!target) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan" },
        { status: 404 }
      );
    }

    if (target.role === "owner") {
      const { count } = await admin
        .from("tenant_members")
        .select("user_id", { count: "exact", head: true })
        .eq("tenant_id", ctx.tenant.id)
        .eq("role", "owner");

      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Minimal harus tersisa 1 owner di tenant ini" },
          { status: 400 }
        );
      }
    }

    const { error } = await admin
      .from("tenant_members")
      .delete()
      .eq("tenant_id", ctx.tenant.id)
      .eq("user_id", userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ removed: true, userId });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal menghapus anggota",
      },
      { status: 500 }
    );
  }
}
