import { uid, type EditorLayer, type EditorTemplate } from "./editorStore";
import type { TemplateSlot } from "@/types/database";

export const GOOGLE_FONT_NAMES = [
  "Inter",
  "Playfair Display",
  "Montserrat",
  "Bebas Neue",
  "Pacifico",
  "Poppins",
  "Space Mono",
];

export const FONT_FAMILIES = [
  ...GOOGLE_FONT_NAMES,
  "Georgia",
  "Courier New",
  "Impact",
  "Arial",
];

const loadedFonts = new Set(["Inter"]);

export function ensureGoogleFontLoaded(fontFamily?: string) {
  if (!fontFamily || loadedFonts.has(fontFamily)) return;
  if (!GOOGLE_FONT_NAMES.includes(fontFamily) || typeof document === "undefined")
    return;
  loadedFonts.add(fontFamily);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@400;600;700;800&display=swap`;
  document.head.appendChild(link);
}

export const BLEND_MODES = [
  { value: "source-over", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "darken", label: "Darken" },
  { value: "lighten", label: "Lighten" },
] as const;

export function getGradientPoints(
  width: number,
  height: number,
  angleDeg = 45
) {
  const rad = ((Number(angleDeg) || 0) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const len =
    (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
  const dx = Math.cos(rad) * len;
  const dy = Math.sin(rad) * len;
  return {
    start: { x: cx - dx, y: cy - dy },
    end: { x: cx + dx, y: cy + dy },
  };
}

export function createLayer(
  type: EditorLayer["type"],
  overrides: Partial<EditorLayer> = {},
  uidFn: () => string = uid
): EditorLayer {
  const base: Partial<EditorLayer> = {
    id: uidFn(),
    type,
    x: 80,
    y: 80,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: "source-over",
    flipX: false,
    flipY: false,
    shadowEnabled: false,
    shadowColor: "rgba(0,0,0,0.35)",
    shadowBlur: 12,
    shadowOffsetX: 0,
    shadowOffsetY: 6,
  };

  let defaults: Partial<EditorLayer>;
  switch (type) {
    case "slot":
      defaults = {
        name: "Slot",
        width: 420,
        height: 320,
        radius: 0,
        fit: "cover",
      };
      break;
    case "rect":
      defaults = {
        name: "Rectangle",
        width: 240,
        height: 180,
        fill: "#6366f1",
        fillType: "solid",
        gradientColor1: "#6366f1",
        gradientColor2: "#ec4899",
        gradientAngle: 45,
        stroke: "",
        strokeWidth: 0,
        radius: 0,
      };
      break;
    case "ellipse":
      defaults = {
        name: "Ellipse",
        width: 200,
        height: 200,
        fill: "#ec4899",
        fillType: "solid",
        gradientColor1: "#ec4899",
        gradientColor2: "#f59e0b",
        gradientAngle: 45,
        stroke: "",
        strokeWidth: 0,
      };
      break;
    case "star":
      defaults = {
        name: "Star",
        width: 180,
        height: 180,
        numPoints: 5,
        innerRadiusRatio: 0.45,
        fill: "#f59e0b",
        fillType: "solid",
        gradientColor1: "#f59e0b",
        gradientColor2: "#ef4444",
        gradientAngle: 45,
        stroke: "",
        strokeWidth: 0,
      };
      break;
    case "polygon":
      defaults = {
        name: "Polygon",
        width: 180,
        height: 180,
        sides: 6,
        fill: "#10b981",
        fillType: "solid",
        gradientColor1: "#10b981",
        gradientColor2: "#06b6d4",
        gradientAngle: 45,
        stroke: "",
        strokeWidth: 0,
      };
      break;
    case "line":
      defaults = {
        name: "Line",
        width: 260,
        height: 6,
        stroke: "#111827",
        strokeWidth: 6,
      };
      break;
    case "arrow":
      defaults = {
        name: "Arrow",
        width: 240,
        height: 24,
        stroke: "#111827",
        strokeWidth: 6,
        pointerLength: 18,
        pointerWidth: 18,
      };
      break;
    case "text":
      defaults = {
        name: "Text",
        width: 320,
        height: 64,
        text: "Double-click to edit",
        fontFamily: "Inter",
        fontSize: 44,
        fontWeight: "700",
        color: "#111827",
        align: "center",
        letterSpacing: 0,
        lineHeight: 1.2,
        stroke: "",
        strokeWidth: 0,
      };
      break;
    case "image":
      defaults = {
        name: "Image",
        width: 260,
        height: 260,
        src: "",
        fit: "contain",
        radius: 0,
      };
      break;
    case "group":
      defaults = {
        name: "Group",
        width: 200,
        height: 200,
        children: [],
        collapsed: false,
      };
      break;
    default:
      defaults = {
        name: "Layer",
        width: 200,
        height: 200,
      };
  }

  return { ...base, ...defaults, ...overrides } as EditorLayer;
}

function normalizeLayerRecursive(
  layer: Partial<EditorLayer>,
  index: number
): EditorLayer {
  const normalized: EditorLayer = {
    id: layer.id || uid(),
    x: Number(layer.x) || 0,
    y: Number(layer.y) || 0,
    width: Number(layer.width) || 100,
    height: Number(layer.height) || 100,
    opacity: 1,
    visible: true,
    locked: false,
    rotation: 0,
    blendMode: "source-over",
    flipX: false,
    flipY: false,
    shadowEnabled: false,
    ...layer,
    type: layer.type || "slot",
    name: layer.name || `Layer ${index + 1}`,
  };
  if (normalized.type === "text" && normalized.fontFamily) {
    ensureGoogleFontLoaded(normalized.fontFamily);
  }
  if (normalized.type === "group" && Array.isArray(normalized.children)) {
    normalized.children = normalized.children.map((c, idx) =>
      normalizeLayerRecursive(c, idx)
    );
  }
  return normalized;
}

export function hydrateLayersFromTemplate(
  template: Partial<EditorTemplate>
): EditorLayer[] {
  if (Array.isArray(template?.layers) && template.layers.length > 0) {
    return template.layers.map((layer, index) =>
      normalizeLayerRecursive(layer, index)
    );
  }

  const slots = Array.isArray(template?.slots) ? template.slots : [];
  return slots.map((slot, index) =>
    normalizeLayerRecursive(
      {
        ...slot,
        type: "slot",
        name: slot.name || `Slot ${index + 1}`,
        rotation: Number(slot.rotation) || 0,
        radius: Number(slot.radius) || 0,
        fit: typeof slot.fit === "string" ? slot.fit : "cover",
      },
      index
    )
  );
}

function collectSlots(
  layers: EditorLayer[],
  offsetX = 0,
  offsetY = 0,
  acc: TemplateSlot[] = []
): TemplateSlot[] {
  for (const layer of layers) {
    if (layer.type === "slot") {
      acc.push({
        id: layer.id,
        name: layer.name,
        x: Math.round(layer.x + offsetX),
        y: Math.round(layer.y + offsetY),
        width: Math.round(layer.width),
        height: Math.round(layer.height),
        rotation: Number(layer.rotation) || 0,
        radius: Number(layer.radius) || 0,
        fit: layer.fit || "cover",
        mirror: layer.mirror == null ? true : Boolean(layer.mirror),
      });
    } else if (layer.type === "group" && Array.isArray(layer.children)) {
      collectSlots(layer.children, offsetX + layer.x, offsetY + layer.y, acc);
    }
  }
  return acc;
}

export function syncSlotsFromLayers(layers: EditorLayer[] = []): TemplateSlot[] {
  return collectSlots(layers, 0, 0, []);
}

export function hasDecorativeLayers(layers: EditorLayer[] = []): boolean {
  return layers.some((layer) => {
    if (layer.visible === false) return false;
    if (layer.type === "group") {
      return hasDecorativeLayers(layer.children || []);
    }
    return layer.type !== "slot";
  });
}

export function groupLayers(
  layers: EditorLayer[],
  selectedIds: string[],
  uidFn: () => string = uid
): { layers: EditorLayer[]; groupId: string } | null {
  const selectedSet = new Set(selectedIds);
  const targets = layers.filter((l) => selectedSet.has(l.id));
  if (targets.length < 2) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const l of targets) {
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y);
    maxX = Math.max(maxX, l.x + l.width);
    maxY = Math.max(maxY, l.y + l.height);
  }

  const groupLayer = createLayer(
    "group",
    {
      name: `Group ${layers.filter((l) => l.type === "group").length + 1}`,
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(20, Math.round(maxX - minX)),
      height: Math.max(20, Math.round(maxY - minY)),
      children: targets.map((child) => ({
        ...child,
        x: child.x - minX,
        y: child.y - minY,
      })),
    },
    uidFn
  );

  let insertIndex = 0;
  layers.forEach((l, idx) => {
    if (selectedSet.has(l.id)) insertIndex = idx;
  });

  const remaining: EditorLayer[] = [];
  let inserted = false;
  layers.forEach((l, idx) => {
    if (selectedSet.has(l.id)) {
      if (idx === insertIndex && !inserted) {
        remaining.push(groupLayer);
        inserted = true;
      }
    } else {
      remaining.push(l);
    }
  });
  if (!inserted) remaining.push(groupLayer);

  return { layers: remaining, groupId: groupLayer.id };
}

export function ungroupLayer(
  layers: EditorLayer[],
  groupId: string
): { layers: EditorLayer[]; childIds: string[] } | null {
  const idx = layers.findIndex((l) => l.id === groupId && l.type === "group");
  if (idx < 0) return null;
  const group = layers[idx];
  const children = (group.children || []).map((child) => ({
    ...child,
    x: Math.round(group.x + child.x),
    y: Math.round(group.y + child.y),
  }));
  const next = [...layers];
  next.splice(idx, 1, ...children);
  return { layers: next, childIds: children.map((c) => c.id) };
}
