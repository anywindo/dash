import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Voucher } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      isActive?: boolean;
    };
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { error: "isActive harus berupa boolean" },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: voucher, error } = await admin
      .from("vouchers")
      .update({ is_active: body.isActive })
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .select("*")
      .maybeSingle<Voucher>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!voucher) {
      return NextResponse.json(
        { error: "Voucher tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ voucher });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal memperbarui voucher",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const { data: deleted, error } = await admin
      .from("vouchers")
      .delete()
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .select("id")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!deleted) {
      return NextResponse.json(
        { error: "Voucher tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ deleted: true, id: deleted.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus voucher" },
      { status: 500 }
    );
  }
}
