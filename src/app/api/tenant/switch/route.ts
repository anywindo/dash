import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      tenantId?: string;
    };
    const tenantId =
      typeof body.tenantId === "string" ? body.tenantId.trim() : "";

    const matched = ctx.memberships.find((m) => m.tenant.id === tenantId);
    if (!matched) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke tenant tersebut" },
        { status: 403 }
      );
    }

    const response = NextResponse.json({
      ok: true,
      tenantId: matched.tenant.id,
    });
    response.cookies.set("ibooth_tenant_id", matched.tenant.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Gagal berpindah tenant",
      },
      { status: 500 }
    );
  }
}
