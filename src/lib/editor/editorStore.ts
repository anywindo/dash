import { create } from "zustand";
import { DEFAULT_PRESET_ID, getCanvasPreset } from "@/lib/templates";
import type { TemplateSlot, TemplateSyncMode } from "@/types/database";

export function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export interface EditorLayer {
  id: string;
  type:
    | "slot"
    | "rect"
    | "ellipse"
    | "star"
    | "polygon"
    | "line"
    | "arrow"
    | "text"
    | "image"
    | "group";
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
  blendMode?: string;
  flipX?: boolean;
  flipY?: boolean;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  radius?: number;
  fit?: string;
  mirror?: boolean;
  fill?: string;
  fillType?: "solid" | "gradient";
  gradientColor1?: string;
  gradientColor2?: string;
  gradientAngle?: number;
  stroke?: string;
  strokeWidth?: number;
  numPoints?: number;
  innerRadiusRatio?: number;
  sides?: number;
  pointerLength?: number;
  pointerWidth?: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  color?: string;
  align?: "left" | "center" | "right";
  letterSpacing?: number;
  lineHeight?: number;
  src?: string;
  children?: EditorLayer[];
  collapsed?: boolean;
  [key: string]: unknown;
}

export interface EditorTemplate {
  id: string;
  name: string;
  description: string;
  presetId: string;
  dpi: number;
  width: number;
  height: number;
  bleed: number;
  backgroundColor: string;
  frameImage: string;
  slots: TemplateSlot[];
  layers: EditorLayer[];
  tags: string[];
  theme: string;
  colorStyle: string;
  photoCount: number;
  isActive: boolean;
  syncMode: TemplateSyncMode;
  targetDeviceIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export function createDefaultEditorTemplate(): EditorTemplate {
  const preset = getCanvasPreset(DEFAULT_PRESET_ID);
  const slots: TemplateSlot[] = [0, 1, 2].map((index) => ({
    id: uid(),
    name: `Slot ${index + 1}`,
    x: 45,
    y: 90 + index * 515,
    width: 512,
    height: 465,
    rotation: 0,
    radius: 0,
    fit: "cover",
    mirror: true,
  }));

  return {
    id: "default-template",
    name: "Untitled Template",
    description: "",
    presetId: preset.id,
    dpi: preset.dpi,
    width: preset.width,
    height: preset.height,
    bleed: 2,
    backgroundColor: "#ffffff",
    frameImage: "",
    slots,
    layers: [],
    tags: [],
    theme: "General",
    colorStyle: "Light",
    photoCount: 3,
    isActive: true,
    syncMode: "all",
    targetDeviceIds: [],
  };
}

export function normalizeEditorTemplate(
  rawInput: EditorTemplate | (Partial<EditorTemplate> & Record<string, unknown>)
): EditorTemplate {
  const raw = rawInput as Partial<EditorTemplate> & Record<string, unknown>;
  const presetId =
    (typeof raw.presetId === "string" && raw.presetId) ||
    (typeof raw.preset_id === "string" && raw.preset_id) ||
    DEFAULT_PRESET_ID;
  const preset = getCanvasPreset(presetId);
  const slots = Array.isArray(raw.slots) ? (raw.slots as TemplateSlot[]) : [];
  const layers = Array.isArray(raw.layers) ? (raw.layers as EditorLayer[]) : [];

  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : "default-template",
    name: typeof raw.name === "string" && raw.name ? raw.name : "Untitled Template",
    description: typeof raw.description === "string" ? raw.description : "",
    presetId: preset.id,
    dpi: Number(raw.dpi) || preset.dpi || 300,
    width: Number(raw.width) || preset.width,
    height: Number(raw.height) || preset.height,
    bleed: raw.bleed !== undefined ? Number(raw.bleed) : 2,
    backgroundColor:
      (typeof raw.backgroundColor === "string" && raw.backgroundColor) ||
      (typeof raw.background_color === "string" && raw.background_color) ||
      "#ffffff",
    frameImage:
      (typeof raw.frameImage === "string" && raw.frameImage) ||
      (typeof raw.frame_image_url === "string" && raw.frame_image_url) ||
      "",
    slots,
    layers,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    theme: typeof raw.theme === "string" && raw.theme ? raw.theme : "General",
    colorStyle:
      (typeof raw.colorStyle === "string" && raw.colorStyle) ||
      (typeof raw.color_style === "string" && raw.color_style) ||
      "Light",
    photoCount: Number(raw.photoCount) || slots.length || 3,
    isActive: typeof raw.isActive === "boolean" ? raw.isActive : typeof raw.is_active === "boolean" ? raw.is_active : true,
    syncMode:
      raw.syncMode === "selected" || raw.syncMode === "none" || raw.syncMode === "all"
        ? raw.syncMode
        : raw.sync_mode === "selected" || raw.sync_mode === "none" || raw.sync_mode === "all"
          ? raw.sync_mode
          : "all",
    targetDeviceIds: Array.isArray(raw.targetDeviceIds)
      ? (raw.targetDeviceIds as string[])
      : Array.isArray(raw.target_device_ids)
        ? (raw.target_device_ids as string[])
        : [],
    createdAt:
      (typeof raw.createdAt === "string" && raw.createdAt) ||
      (typeof raw.created_at === "string" && raw.created_at) ||
      undefined,
    updatedAt:
      (typeof raw.updatedAt === "string" && raw.updatedAt) ||
      (typeof raw.updated_at === "string" && raw.updated_at) ||
      undefined,
  };
}

interface EditorStoreState {
  template: EditorTemplate;
  pastTemplates: EditorTemplate[];
  futureTemplates: EditorTemplate[];
  selectedSlotId: string | null;
  zoom: number;
  pan: { x: number; y: number };
  setTemplate: (template: EditorTemplate) => void;
  setSelectedSlotId: (id: string | null) => void;
  setZoom: (zoom: number | ((prev: number) => number)) => void;
  setPan: (pan: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => void;
  resetTemplate: () => void;
  commitTemplate: () => void;
  undo: () => void;
  redo: () => void;
}

export const useEditorStore = create<EditorStoreState>((set) => {
  const initialTemplate = createDefaultEditorTemplate();
  return {
    template: initialTemplate,
    pastTemplates: [],
    futureTemplates: [],
    selectedSlotId: initialTemplate.slots[0]?.id || null,
    zoom: 0.45,
    pan: { x: 0, y: 0 },

    setTemplate: (template) => set({ template }),
    setSelectedSlotId: (selectedSlotId) => set({ selectedSlotId }),
    setZoom: (zoomOrUpdater) =>
      set((state) => ({
        zoom:
          typeof zoomOrUpdater === "function"
            ? zoomOrUpdater(state.zoom)
            : zoomOrUpdater,
      })),
    setPan: (panOrUpdater) =>
      set((state) => ({
        pan:
          typeof panOrUpdater === "function"
            ? panOrUpdater(state.pan)
            : panOrUpdater,
      })),
    resetTemplate: () => {
      const template = createDefaultEditorTemplate();
      set({
        template,
        pastTemplates: [],
        futureTemplates: [],
        selectedSlotId: template.slots[0]?.id || null,
      });
    },
    commitTemplate: () =>
      set((state) => {
        const past = [...state.pastTemplates, structuredClone(state.template)];
        if (past.length > 50) past.shift();
        return { pastTemplates: past, futureTemplates: [] };
      }),
    undo: () =>
      set((state) => {
        if (state.pastTemplates.length === 0) return state;
        const previous = state.pastTemplates[state.pastTemplates.length - 1];
        const newPast = state.pastTemplates.slice(0, -1);
        return {
          template: previous,
          pastTemplates: newPast,
          futureTemplates: [
            structuredClone(state.template),
            ...state.futureTemplates,
          ],
        };
      }),
    redo: () =>
      set((state) => {
        if (state.futureTemplates.length === 0) return state;
        const next = state.futureTemplates[0];
        const newFuture = state.futureTemplates.slice(1);
        return {
          template: next,
          pastTemplates: [
            ...state.pastTemplates,
            structuredClone(state.template),
          ],
          futureTemplates: newFuture,
        };
      }),
  };
});
