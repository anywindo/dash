import { NextResponse } from "next/server";
import { getDashboardContext, verifyAccountPassword } from "@/lib/dashboardAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getStaleCommandCutoffIso,
  mergeHardwareSettingsPayload,
} from "@/lib/deviceSync";
import type { CommandType, DeviceCommand } from "@/types/database";

export const runtime = "nodejs";
export const preferredRegion = "sin1";

const ALLOWED_COMMANDS = new Set<CommandType>([
  "grant_free_session",
  "force_logout",
  "reload_ui",
  "restart_app",
  "reset_to_idle",
  "test_print",
  "test_camera",
  "unlock_settings",
  "update_hardware_settings",
  "sync_local_templates",
]);

export async function POST(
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
      commandType?: CommandType;
      password?: string;
      payload?: {
        count?: unknown;
        minutes?: unknown;
        note?: unknown;
        deviceId?: unknown;
        cameraSettings?: unknown;
        printerSettings?: unknown;
        exportSettings?: unknown;
        kioskOptions?: unknown;
        brandingOptions?: unknown;
      };
    };

    if (!body.commandType || !ALLOWED_COMMANDS.has(body.commandType)) {
      return NextResponse.json(
        { error: "commandType tidak valid" },
        { status: 400 }
      );
    }

    if (body.commandType === "force_logout") {
      const verified = await verifyAccountPassword(
        ctx.user.email,
        body.password
      );
      if (!verified.ok) {
        return NextResponse.json(
          { error: verified.error },
          { status: verified.status }
        );
      }
    }

    const commandPayload: Record<string, unknown> = {};
    if (body.commandType === "grant_free_session") {
      const rawCount = body.payload?.count ?? 1;
      const parsedCount = Number(rawCount);
      if (
        !Number.isInteger(parsedCount) ||
        parsedCount < 1 ||
        parsedCount > 10
      ) {
        return NextResponse.json(
          { error: "Jumlah sesi gratis harus antara 1 hingga 10" },
          { status: 400 }
        );
      }
      commandPayload.count = parsedCount;
    }

    if (body.commandType === "unlock_settings") {
      const rawMinutes = body.payload?.minutes ?? 5;
      const parsedMinutes = Number(rawMinutes);
      if (
        !Number.isInteger(parsedMinutes) ||
        parsedMinutes < 1 ||
        parsedMinutes > 30
      ) {
        return NextResponse.json(
          { error: "Durasi unlock setelan harus antara 1 hingga 30 menit" },
          { status: 400 }
        );
      }
      commandPayload.minutes = parsedMinutes;
    }

    if (body.commandType === "update_hardware_settings") {
      const cs = body.payload?.cameraSettings;
      const ps = body.payload?.printerSettings;
      const es = body.payload?.exportSettings;
      const ko = body.payload?.kioskOptions;
      const bo = body.payload?.brandingOptions;

      if (cs && typeof cs === "object" && !Array.isArray(cs)) {
        const camObj = cs as Record<string, unknown>;
        commandPayload.cameraSettings = {
          deviceId: typeof camObj.deviceId === "string" ? camObj.deviceId.slice(0, 256) : "",
          deviceLabel: typeof camObj.deviceLabel === "string" ? camObj.deviceLabel.slice(0, 256) : "",
        };
      }

      if (ps && typeof ps === "object" && !Array.isArray(ps)) {
        const prnObj = ps as Record<string, unknown>;
        const rawOpts = prnObj.optionsByPrinter;
        const cleanOpts: Record<string, Record<string, string>> = {};
        if (rawOpts && typeof rawOpts === "object" && !Array.isArray(rawOpts)) {
          for (const [pName, optMap] of Object.entries(rawOpts as Record<string, unknown>)) {
            if (optMap && typeof optMap === "object" && !Array.isArray(optMap)) {
              const inner: Record<string, string> = {};
              for (const [k, v] of Object.entries(optMap as Record<string, unknown>)) {
                if (typeof v === "string") {
                  inner[k.slice(0, 128)] = v.slice(0, 128);
                }
              }
              cleanOpts[pName.slice(0, 128)] = inner;
            }
          }
        }
        commandPayload.printerSettings = {
          enabled: Boolean(prnObj.enabled),
          deviceName: typeof prnObj.deviceName === "string" ? prnObj.deviceName.slice(0, 128) : "",
          optionsByPrinter: cleanOpts,
        };
      }

      if (es && typeof es === "object" && !Array.isArray(es)) {
        const esObj = es as Record<string, unknown>;
        const parsedPpi = Number(esObj.ppi);
        const parsedBleed = Number(esObj.bleed);
        commandPayload.exportSettings = {
          format: esObj.format === "jpeg" ? "jpeg" : "png",
          ppi: [150, 300, 600].includes(parsedPpi) ? parsedPpi : 300,
          colorMode: esObj.colorMode === "cmyk" ? "cmyk" : "rgb",
          includeBleed: Boolean(esObj.includeBleed),
          bleed: Number.isFinite(parsedBleed)
            ? Math.min(25, Math.max(0, parsedBleed))
            : 2,
          bleedColor:
            typeof esObj.bleedColor === "string" &&
            /^#[0-9a-fA-F]{6}$/.test(esObj.bleedColor.trim())
              ? esObj.bleedColor.trim()
              : "#ffffff",
        };
      }

      if (ko && typeof ko === "object" && !Array.isArray(ko)) {
        const koObj = ko as Record<string, unknown>;
        const cleanKo: Record<string, unknown> = {};

        if (typeof koObj.kioskActive === "boolean") {
          cleanKo.kioskActive = koObj.kioskActive;
        }
        if (koObj.sessionDurationMinutes !== undefined) {
          const mins = Number(koObj.sessionDurationMinutes);
          if (Number.isFinite(mins)) {
            cleanKo.sessionDurationMinutes = Math.min(120, Math.max(0, Math.round(mins)));
          }
        }
        if (koObj.maxPrintCopies !== undefined) {
          const copies = Number(koObj.maxPrintCopies);
          if (Number.isFinite(copies)) {
            cleanKo.maxPrintCopies = Math.min(20, Math.max(0, Math.round(copies)));
          }
        }
        if (typeof koObj.termsEnabled === "boolean") {
          cleanKo.termsEnabled = koObj.termsEnabled;
        }
        if (typeof koObj.termsTitle === "string") {
          cleanKo.termsTitle = koObj.termsTitle.trim().slice(0, 120) || "Terms & Privacy";
        }
        if (typeof koObj.customTermsMarkdown === "string") {
          cleanKo.customTermsMarkdown = koObj.customTermsMarkdown.slice(0, 16000);
        }

        const boolKeys = [
          "disableLogin",
          "disableEditing",
          "disableLanguageSwitch",
          "disableThemeSwitch",
          "disableTutorial",
          "disableCloudTemplates",
          "disableCatalogFilters",
          "disableTemplateSocial",
          "allowBackToCatalog",
          "disableCameraSelect",
          "disableEffects",
          "disableRetake",
          "disableMirrorToggle",
          "disableTimerControl",
          "disableAutoMode",
          "disablePrinting",
          "disableQrShare",
          "allowDirectDownload",
          "disableLiveOutputs",
          "disableBackToBooth",
        ] as const;

        for (const key of boolKeys) {
          if (typeof koObj[key] === "boolean") {
            cleanKo[key] = koObj[key];
          }
        }

        if (Object.keys(cleanKo).length > 0) {
          commandPayload.kioskOptions = cleanKo;
        }
      }

      if (bo && typeof bo === "object" && !Array.isArray(bo)) {
        const boObj = bo as Record<string, unknown>;
        const cleanBo: Record<string, unknown> = {};
        const isHex = (v: unknown): v is string =>
          typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim());

        if (typeof boObj.welcomeEnabled === "boolean") {
          cleanBo.welcomeEnabled = boObj.welcomeEnabled;
        }
        if (typeof boObj.welcomeTitle === "string") {
          cleanBo.welcomeTitle = boObj.welcomeTitle.slice(0, 120);
        }
        if (typeof boObj.welcomeSubtitle === "string") {
          cleanBo.welcomeSubtitle = boObj.welcomeSubtitle.slice(0, 240);
        }
        if (typeof boObj.welcomeButtonText === "string") {
          cleanBo.welcomeButtonText = boObj.welcomeButtonText.slice(0, 80);
        }
        if (typeof boObj.welcomeLogoUrl === "string") {
          cleanBo.welcomeLogoUrl = boObj.welcomeLogoUrl.slice(0, 350_000);
        }
        if (
          boObj.welcomeBackgroundType === "color" ||
          boObj.welcomeBackgroundType === "image"
        ) {
          cleanBo.welcomeBackgroundType = boObj.welcomeBackgroundType;
        }
        if (isHex(boObj.welcomeBackgroundColor)) {
          cleanBo.welcomeBackgroundColor = boObj.welcomeBackgroundColor.trim();
        }
        if (typeof boObj.welcomeBackgroundImage === "string") {
          cleanBo.welcomeBackgroundImage = boObj.welcomeBackgroundImage.slice(
            0,
            350_000
          );
        }
        const sharedAccent = isHex(boObj.welcomeAccentColor)
          ? boObj.welcomeAccentColor.trim()
          : isHex(boObj.mainUiAccentColor)
            ? boObj.mainUiAccentColor.trim()
            : null;
        if (sharedAccent) {
          cleanBo.welcomeAccentColor = sharedAccent;
          cleanBo.mainUiAccentColor = sharedAccent;
        }
        if (isHex(boObj.welcomeTextColor)) {
          cleanBo.welcomeTextColor = boObj.welcomeTextColor.trim();
        }
        if (boObj.welcomeOverlayOpacity !== undefined) {
          const op = Number(boObj.welcomeOverlayOpacity);
          if (Number.isFinite(op)) {
            cleanBo.welcomeOverlayOpacity =
              Math.round(Math.min(1, Math.max(0, op)) * 100) / 100;
          }
        }
        if (typeof boObj.mainUiBrandName === "string") {
          cleanBo.mainUiBrandName = boObj.mainUiBrandName.slice(0, 80);
        }
        if (
          boObj.mainUiTheme === "inherit" ||
          boObj.mainUiTheme === "light" ||
          boObj.mainUiTheme === "dark"
        ) {
          cleanBo.mainUiTheme = boObj.mainUiTheme;
        }
        if (typeof boObj.mainUiLogoUrl === "string") {
          cleanBo.mainUiLogoUrl = boObj.mainUiLogoUrl.slice(0, 350_000);
        }
        if (Object.keys(cleanBo).length > 0) {
          commandPayload.brandingOptions = cleanBo;
        }
      }

      if (
        !commandPayload.cameraSettings &&
        !commandPayload.printerSettings &&
        !commandPayload.exportSettings &&
        !commandPayload.kioskOptions &&
        !commandPayload.brandingOptions
      ) {
        return NextResponse.json(
          {
            error:
              "Payload cameraSettings, printerSettings, exportSettings, kioskOptions, atau brandingOptions wajib diisi",
          },
          { status: 400 }
        );
      }
    }

    if (body.commandType === "test_camera") {
      if (typeof body.payload?.deviceId === "string" && body.payload.deviceId.trim()) {
        commandPayload.deviceId = body.payload.deviceId.trim().slice(0, 256);
      }
    }

    if (typeof body.payload?.note === "string" && body.payload.note.trim()) {
      commandPayload.note = body.payload.note.trim().slice(0, 140);
    }

    const admin = createSupabaseAdminClient();
    const { data: device } = await admin
      .from("kiosk_devices")
      .select("id")
      .eq("id", id)
      .eq("tenant_id", ctx.tenant.id)
      .maybeSingle();

    if (!device) {
      return NextResponse.json(
        { error: "Perangkat tidak ditemukan" },
        { status: 404 }
      );
    }

    const staleCutoffIso = getStaleCommandCutoffIso();
    await admin
      .from("device_commands")
      .update({ status: "expired" })
      .eq("device_id", device.id)
      .eq("status", "pending")
      .lt("created_at", staleCutoffIso);

    let payloadToInsert: Record<string, unknown> = commandPayload;
    if (body.commandType === "update_hardware_settings") {
      const { data: pendingHardware } = await admin
        .from("device_commands")
        .select("payload")
        .eq("device_id", device.id)
        .eq("command_type", "update_hardware_settings")
        .eq("status", "pending")
        .order("created_at", { ascending: true });

      let merged: Record<string, unknown> = {};
      for (const row of pendingHardware ?? []) {
        merged = mergeHardwareSettingsPayload(merged, row.payload);
      }
      payloadToInsert = mergeHardwareSettingsPayload(merged, commandPayload);

      await admin
        .from("device_commands")
        .update({ status: "expired" })
        .eq("device_id", device.id)
        .eq("command_type", "update_hardware_settings")
        .eq("status", "pending");
    } else if (body.commandType === "test_camera" || body.commandType === "sync_local_templates") {
      await admin
        .from("device_commands")
        .update({ status: "expired" })
        .eq("device_id", device.id)
        .eq("command_type", body.commandType)
        .eq("status", "pending");
    } else {
      const { data: existingPending } = await admin
        .from("device_commands")
        .select("id")
        .eq("device_id", device.id)
        .eq("command_type", body.commandType)
        .eq("status", "pending")
        .limit(1)
        .maybeSingle();

      if (existingPending) {
        return NextResponse.json(
          { error: "Perintah yang sama masih menunggu konfirmasi dari kiosk" },
          { status: 409 }
        );
      }
    }

    const { data: command, error } = await admin
      .from("device_commands")
      .insert({
        device_id: device.id,
        tenant_id: ctx.tenant.id,
        command_type: body.commandType,
        status: "pending",
        payload: payloadToInsert,
        created_by: ctx.user.id,
      })
      .select("*")
      .single<DeviceCommand>();

    if (error || !command) {
      return NextResponse.json(
        { error: error?.message || "Gagal mengirim perintah" },
        { status: 500 }
      );
    }

    return NextResponse.json({ command }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
