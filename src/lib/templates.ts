import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  TemplateSlot,
  TemplateSyncMode,
  TenantTemplate,
} from "@/types/database";

export interface CanvasPreset {
  id: string;
  name: string;
  width: number;
  height: number;
  mmWidth: number;
  mmHeight: number;
  dpi: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  {
    id: "strip-51x152",
    name: "Photo Strip 51 x 152 mm",
    width: 602,
    height: 1795,
    mmWidth: 51,
    mmHeight: 152,
    dpi: 300,
  },
  {
    id: "strip-2x6",
    name: "Photo Strip 2 x 6 in",
    width: 600,
    height: 1800,
    mmWidth: 50.8,
    mmHeight: 152.4,
    dpi: 300,
  },
  {
    id: "print-4x6-portrait",
    name: "Print 4 x 6 in Portrait",
    width: 1200,
    height: 1800,
    mmWidth: 101.6,
    mmHeight: 152.4,
    dpi: 300,
  },
  {
    id: "print-4x6-landscape",
    name: "Print 6 x 4 in Landscape",
    width: 1800,
    height: 1200,
    mmWidth: 152.4,
    mmHeight: 101.6,
    dpi: 300,
  },
  {
    id: "square-4x4",
    name: "Square 4 x 4 in",
    width: 1200,
    height: 1200,
    mmWidth: 101.6,
    mmHeight: 101.6,
    dpi: 300,
  },
];

export const TEMPLATE_THEMES = [
  "General",
  "Wedding",
  "Birthday",
  "Graduation",
  "Anniversary",
  "Party & Festival",
  "Corporate",
  "Baby & Bridal Shower",
  "Retro & Vintage",
  "Seasonal & Holiday",
  "Movie",
  "Other",
] as const;

export const TEMPLATE_COLOR_STYLES = [
  "Light",
  "Dark",
  "Monochrome",
  "Colorful",
] as const;

export const DEFAULT_PRESET_ID = "strip-51x152";
export const OUTPUT_PRESET =
  CANVAS_PRESETS.find((preset) => preset.id === DEFAULT_PRESET_ID) ||
  CANVAS_PRESETS[0];

export function getCanvasPreset(id?: string | null): CanvasPreset {
  return CANVAS_PRESETS.find((preset) => preset.id === id) || OUTPUT_PRESET;
}

export function formatMm(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export interface ValidatedTemplateInput {
  name: string;
  description: string;
  preset_id: string;
  dpi: number;
  width: number;
  height: number;
  bleed: number;
  background_color: string;
  slots: TemplateSlot[];
  layers: Record<string, unknown>[];
  frame_image_url: string | null;
  tags: string[];
  theme: string;
  color_style: string;
  is_active: boolean;
  sync_mode: TemplateSyncMode;
  target_device_ids: string[];
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(id: unknown): id is string {
  return typeof id === "string" && UUID_REGEX.test(id.trim());
}

export function validateTemplatePayload(
  raw: unknown
):
  | { ok: true; data: ValidatedTemplateInput }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Payload template harus berupa objek JSON." };
  }

  const body = raw as Record<string, unknown>;
  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  const name = (rawName || "Untitled").slice(0, 120);

  const description =
    typeof body.description === "string"
      ? body.description.trim().slice(0, 1000)
      : "";

  const presetId =
    typeof body.preset_id === "string" && body.preset_id.trim()
      ? body.preset_id.trim().slice(0, 64)
      : typeof body.presetId === "string" && body.presetId.trim()
        ? body.presetId.trim().slice(0, 64)
        : DEFAULT_PRESET_ID;

  const preset = getCanvasPreset(presetId);

  const parsedDpi = Number(body.dpi);
  const dpi =
    Number.isFinite(parsedDpi) && parsedDpi >= 72 && parsedDpi <= 600
      ? Math.round(parsedDpi)
      : preset.dpi;

  const parsedWidth = Number(body.width);
  const width =
    Number.isFinite(parsedWidth) && parsedWidth >= 100 && parsedWidth <= 6000
      ? Math.round(parsedWidth)
      : preset.width;

  const parsedHeight = Number(body.height);
  const height =
    Number.isFinite(parsedHeight) && parsedHeight >= 100 && parsedHeight <= 6000
      ? Math.round(parsedHeight)
      : preset.height;

  const parsedBleed = Number(body.bleed);
  const bleed =
    Number.isFinite(parsedBleed) && parsedBleed >= 0 && parsedBleed <= 25
      ? Math.round(parsedBleed)
      : 2;

  const rawBg =
    typeof body.background_color === "string"
      ? body.background_color
      : typeof body.backgroundColor === "string"
        ? body.backgroundColor
        : typeof body.background === "string"
          ? body.background
          : "#ffffff";
  const backgroundColor = /^#[0-9a-fA-F]{6}$/.test(rawBg.trim())
    ? rawBg.trim()
    : "#ffffff";

  if (!Array.isArray(body.slots) || body.slots.length === 0) {
    return { ok: false, error: "Template harus memiliki minimal 1 slot foto." };
  }
  if (body.slots.length > 24) {
    return { ok: false, error: "Maksimal 24 slot foto per template." };
  }

  const slots: TemplateSlot[] = [];
  for (let i = 0; i < body.slots.length; i++) {
    const s = body.slots[i];
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      return { ok: false, error: `Slot #${i + 1} tidak valid.` };
    }
    const obj = s as Record<string, unknown>;
    const sx = Number(obj.x);
    const sy = Number(obj.y);
    const sw = Number(obj.width);
    const sh = Number(obj.height);
    if (
      !Number.isFinite(sx) ||
      !Number.isFinite(sy) ||
      !Number.isFinite(sw) ||
      !Number.isFinite(sh) ||
      sw < 20 ||
      sh < 20
    ) {
      return { ok: false, error: `Dimensi slot #${i + 1} tidak valid.` };
    }
    slots.push({
      ...obj,
      id:
        typeof obj.id === "string" && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `slot-${i + 1}`,
      name:
        typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim().slice(0, 64)
          : `Slot ${i + 1}`,
      x: Math.round(sx),
      y: Math.round(sy),
      width: Math.round(sw),
      height: Math.round(sh),
      radius: Number.isFinite(Number(obj.radius))
        ? Math.max(0, Math.min(300, Math.round(Number(obj.radius))))
        : 0,
      rotation: Number.isFinite(Number(obj.rotation)) ? Number(obj.rotation) : 0,
    });
  }

  let layers: Record<string, unknown>[] = [];
  if (Array.isArray(body.layers)) {
    if (body.layers.length > 120) {
      return { ok: false, error: "Maksimal 120 layer per template." };
    }
    const cleaned = body.layers.filter(
      (l): l is Record<string, unknown> =>
        Boolean(l) && typeof l === "object" && !Array.isArray(l)
    );
    if (JSON.stringify(cleaned).length > 1_500_000) {
      return {
        ok: false,
        error: "Ukuran data layer melebihi batas 1.5 MB.",
      };
    }
    layers = cleaned;
  }

  const rawFrame =
    typeof body.frame_image_url === "string"
      ? body.frame_image_url.trim()
      : typeof body.frameImage === "string"
        ? body.frameImage.trim()
        : "";
  let frameImageUrl: string | null = null;
  if (rawFrame) {
    if (
      rawFrame.startsWith("data:image/") ||
      rawFrame.startsWith("https://") ||
      rawFrame.startsWith("http://")
    ) {
      frameImageUrl = rawFrame;
    } else {
      return { ok: false, error: "URL atau data frameImage tidak valid." };
    }
  }

  const tags: string[] = [];
  if (Array.isArray(body.tags)) {
    for (const item of body.tags) {
      if (typeof item === "string") {
        const clean = item.trim().slice(0, 40);
        if (clean && !tags.includes(clean)) {
          tags.push(clean);
        }
      }
      if (tags.length >= 15) break;
    }
  }

  const theme =
    typeof body.theme === "string" && body.theme.trim()
      ? body.theme.trim().slice(0, 64)
      : "General";

  const rawColorStyle =
    typeof body.color_style === "string"
      ? body.color_style
      : typeof body.colorStyle === "string"
        ? body.colorStyle
        : "Light";
  const colorStyle = rawColorStyle.trim().slice(0, 40) || "Light";

  const isActive =
    typeof body.is_active === "boolean" ? body.is_active : true;

  const rawSyncMode =
    typeof body.sync_mode === "string" ? body.sync_mode.trim() : "all";
  if (!["all", "selected", "none"].includes(rawSyncMode)) {
    return { ok: false, error: "sync_mode harus bernilai all, selected, atau none." };
  }
  const syncMode = rawSyncMode as TemplateSyncMode;

  const targetDeviceIds: string[] = [];
  if (Array.isArray(body.target_device_ids)) {
    for (const id of body.target_device_ids) {
      if (typeof id === "string" && UUID_REGEX.test(id.trim())) {
        const cleanId = id.trim();
        if (!targetDeviceIds.includes(cleanId)) {
          targetDeviceIds.push(cleanId);
        }
      }
      if (targetDeviceIds.length >= 50) break;
    }
  }

  return {
    ok: true,
    data: {
      name,
      description,
      preset_id: presetId,
      dpi,
      width,
      height,
      bleed,
      background_color: backgroundColor,
      slots,
      layers,
      frame_image_url: frameImageUrl,
      tags,
      theme,
      color_style: colorStyle,
      is_active: isActive,
      sync_mode: syncMode,
      target_device_ids: targetDeviceIds,
    },
  };
}

export function selectTemplatesForDevice(
  templates: TenantTemplate[],
  deviceId: string
): TenantTemplate[] {
  return templates.filter((t) => {
    if (!t.is_active) return false;
    if (t.sync_mode === "all") return true;
    if (t.sync_mode === "selected") {
      return Array.isArray(t.target_device_ids) && t.target_device_ids.includes(deviceId);
    }
    return false;
  });
}

export interface KioskSyncedTemplatePayload {
  id: string;
  tenantTemplateId: string;
  managedByDash: true;
  owner_id: "local";
  name: string;
  description: string;
  presetId: string;
  dpi: number;
  width: number;
  height: number;
  bleed: number;
  backgroundColor: string;
  slots: TemplateSlot[];
  layers: Record<string, unknown>[];
  frameImage: string;
  tags: string[];
  theme: string;
  colorStyle: string;
  photoCount: number;
  created_at: string;
  updated_at: string;
}

export function buildKioskSyncTemplatesPayload(
  templates: TenantTemplate[]
): KioskSyncedTemplatePayload[] {
  return templates.map((t) => ({
    id: t.id,
    tenantTemplateId: t.id,
    managedByDash: true,
    owner_id: "local",
    name: t.name,
    description: t.description || "",
    presetId: t.preset_id || DEFAULT_PRESET_ID,
    dpi: t.dpi || 300,
    width: t.width || 602,
    height: t.height || 1795,
    bleed: t.bleed ?? 2,
    backgroundColor: t.background_color || "#ffffff",
    slots: Array.isArray(t.slots) ? t.slots : [],
    layers: Array.isArray(t.layers) ? t.layers : [],
    frameImage: t.frame_image_url || "",
    tags: Array.isArray(t.tags) ? t.tags : [],
    theme: t.theme || "General",
    colorStyle: t.color_style || "Light",
    photoCount: Array.isArray(t.slots) && t.slots.length > 0 ? t.slots.length : 3,
    created_at: t.created_at,
    updated_at: t.updated_at,
  }));
}

export async function ensureUserProfile(
  admin: SupabaseClient,
  user: User
): Promise<void> {
  const displayName =
    (user.user_metadata?.display_name as string | undefined)?.trim() ||
    (user.user_metadata?.full_name as string | undefined)?.trim() ||
    (user.email ? user.email.split("@")[0] : "iBooth Creator");

  await admin.from("profiles").upsert(
    {
      id: user.id,
      display_name: displayName,
    },
    { onConflict: "id" }
  );
}
