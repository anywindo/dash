import { NextResponse } from "next/server";
import { getDashboardContext } from "@/lib/dashboardAuth";
import { sendAlertWebhook } from "@/lib/alerts";
import { validatePublicWebhookUrl } from "@/lib/safeWebhookUrl";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

export async function POST(request: Request) {
  try {
    const ctx = await getDashboardContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["owner", "admin"].includes(ctx.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      alertWebhookUrl?: string;
      alertTelegramChatId?: string;
    };

    const webhookUrl =
      (typeof body.alertWebhookUrl === "string" &&
        body.alertWebhookUrl.trim()) ||
      ctx.tenant.alert_webhook_url ||
      "";
    const telegramChatId =
      (typeof body.alertTelegramChatId === "string" &&
        body.alertTelegramChatId.trim()) ||
      ctx.tenant.alert_telegram_chat_id ||
      null;

    if (!webhookUrl) {
      return NextResponse.json(
        { error: "Masukkan Webhook URL alert yang valid (https://...)" },
        { status: 400 }
      );
    }
    const checked = await validatePublicWebhookUrl(webhookUrl);
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }

    const result = await sendAlertWebhook({
      webhookUrl,
      telegramChatId,
      title: "Uji Notifikasi",
      lines: ["Ini adalah pesan uji notifikasi proaktif dari iBooth Dash."],
      tenantName: ctx.tenant.merchant_name,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Gagal mengirim notifikasi uji" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Notifikasi uji berhasil dikirim.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal mengirim notifikasi uji",
      },
      { status: 500 }
    );
  }
}
