"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import "./editor.css";
import {
  createDefaultEditorTemplate,
  normalizeEditorTemplate,
  uid,
  useEditorStore,
  type EditorLayer,
  type EditorTemplate,
} from "@/lib/editor/editorStore";
import { getCanvasPreset } from "@/lib/templates";
import { analyzeFrameSlots } from "@/lib/editor/frameSlotAi";
import { compressToTransparentWebp } from "@/lib/editor/compressor";
import {
  clamp,
  distributeSlotsEvenly,
  findBestPresetForFrame,
  generateGridLayoutSlots,
  readFileAsDataUrl,
  readImageSize,
} from "@/lib/editor/editorUtils";
import {
  createLayer,
  groupLayers,
  hasDecorativeLayers,
  hydrateLayersFromTemplate,
  syncSlotsFromLayers,
  ungroupLayer,
} from "@/lib/editor/layerModel";
import { bakeDecorativeLayersToWebp } from "@/lib/editor/layerCompositor";
import { EditorToolbar } from "./EditorToolbar";
import { TemplateSettingsPanel } from "./TemplateSettingsPanel";
import { EditorCanvas } from "./EditorCanvas";
import { SlotsAndInspectorPanel } from "./SlotsAndInspectorPanel";
import { SaveSuccessModal } from "./SaveSuccessModal";
import {
  EditorContextMenu,
  type EditorContextMenuState,
} from "./EditorContextMenu";
import type { EditorToolId } from "./EditorToolDock";
import { TemplateCreationWizard } from "./TemplateCreationWizard";
import { showToast } from "@/components/ui/toast";
import type { KioskDevice } from "@/types/database";

export default function TemplateEditorWorkspace({
  scope,
  initialTemplate,
  openWizardInitially = false,
  devices = [],
}: {
  scope: "local" | "cloud";
  initialTemplate: EditorTemplate | null;
  openWizardInitially?: boolean;
  devices?: Pick<KioskDevice, "id" | "device_name" | "device_id">[];
}) {
  const router = useRouter();
  const frameRef = useRef<HTMLInputElement>(null);
  const imageLayerRef = useRef<HTMLInputElement>(null);
  const replacingImageLayerIdRef = useRef<string | null>(null);

  const template = useEditorStore((s) => s.template);
  const selectedSlotId = useEditorStore((s) => s.selectedSlotId);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const setTemplate = useEditorStore((s) => s.setTemplate);
  const setSelectedSlotId = useEditorStore((s) => s.setSelectedSlotId);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setPan = useEditorStore((s) => s.setPan);
  const commitTemplate = useEditorStore((s) => s.commitTemplate);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const pastTemplates = useEditorStore((s) => s.pastTemplates);
  const futureTemplates = useEditorStore((s) => s.futureTemplates);

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeTool, setActiveTool] = useState<EditorToolId>("select");
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<EditorContextMenuState | null>(
    null
  );
  const [hasClipboard, setHasClipboard] = useState(false);
  const clipboardRef = useRef<EditorLayer[]>([]);
  const [showSaveSuccessModal, setShowSaveSuccessModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "unsaved" | "saving">(
    () => (initialTemplate && initialTemplate.id !== "default-template" ? "saved" : "unsaved")
  );
  const [syncing, setSyncing] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(openWizardInitially);

  // Sync theme with dashboard data-theme attribute
  useEffect(() => {
    const syncTheme = () => {
      setTheme(
        document.documentElement.dataset.theme === "dark" ? "dark" : "light"
      );
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // Hydrate initial template on mount / change
  useEffect(() => {
    const next = initialTemplate
      ? normalizeEditorTemplate(initialTemplate)
      : createDefaultEditorTemplate();
    useEditorStore.setState({
      template: next,
      pastTemplates: [],
      futureTemplates: [],
      selectedSlotId: next.slots[0]?.id || null,
      pan: { x: 0, y: 0 },
    });
    setSelectedLayerIds(next.slots[0]?.id ? [next.slots[0].id] : []);
    setSaveStatus(next.id === "default-template" ? "unsaved" : "saved");
  }, [initialTemplate]);

  const layers = useMemo(() => hydrateLayersFromTemplate(template), [template]);
  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerIds[0]) || null,
    [layers, selectedLayerIds]
  );
  const selectedPreset = useMemo(
    () => getCanvasPreset(template.presetId),
    [template.presetId]
  );

  const setSelection = useCallback(
    (ids: string[]) => {
      const clean = Array.from(new Set(ids)).filter(Boolean);
      setSelectedLayerIds(clean);
      setSelectedSlotId(clean[0] || null);
    },
    [setSelectedSlotId]
  );

  const selectLayer = useCallback(
    (layerId: string, additive = false) => {
      if (!layerId) {
        setSelection([]);
        return;
      }
      if (additive) {
        setSelectedLayerIds((prev) => {
          const exists = prev.includes(layerId);
          const next = exists
            ? prev.filter((id) => id !== layerId)
            : [...prev, layerId];
          setSelectedSlotId(next[0] || null);
          return next;
        });
      } else {
        setSelection([layerId]);
      }
    },
    [setSelection, setSelectedSlotId]
  );

  const updateTemplate = useCallback(
    (nextTemplate: EditorTemplate, commit = true) => {
      if (commit) commitTemplate();
      setSaveStatus("unsaved");
      setTemplate(nextTemplate);
    },
    [commitTemplate, setTemplate]
  );

  const updateLayers = useCallback(
    (
      nextLayers: EditorLayer[],
      extraTemplateFields: Partial<EditorTemplate> = {},
      commit = true
    ) => {
      updateTemplate(
        {
          ...template,
          ...extraTemplateFields,
          layers: nextLayers,
          slots: syncSlotsFromLayers(nextLayers),
        },
        commit
      );
    },
    [template, updateTemplate]
  );

  const addLayer = useCallback(
    (type: EditorLayer["type"], overrides: Partial<EditorLayer> = {}) => {
      const countOfType = layers.filter((l) => l.type === type).length + 1;
      const newLayer = createLayer(
        type,
        {
          name: `${
            type === "slot" ? "Slot" : type[0].toUpperCase() + type.slice(1)
          } ${countOfType}`,
          ...overrides,
        },
        uid
      );
      newLayer.x = clamp(
        newLayer.x,
        0,
        Math.max(0, template.width - newLayer.width)
      );
      newLayer.y = clamp(
        newLayer.y,
        0,
        Math.max(0, template.height - newLayer.height)
      );
      updateLayers([...layers, newLayer]);
      setSelection([newLayer.id]);
    },
    [layers, template.width, template.height, updateLayers, setSelection]
  );

  const updateLayer = useCallback(
    (layerId: string, updates: Partial<EditorLayer>, commit = true) => {
      const nextLayers = layers.map((layer) => {
        if (layer.id !== layerId) return layer;
        const next = { ...layer, ...updates };
        if (next.type === "slot") {
          next.x = clamp(Number(next.x) || 0, 0, template.width - 60);
          next.y = clamp(Number(next.y) || 0, 0, template.height - 60);
          next.width = clamp(
            Number(next.width) || 60,
            60,
            template.width - next.x
          );
          next.height = clamp(
            Number(next.height) || 60,
            60,
            template.height - next.y
          );
          next.radius = clamp(Number(next.radius) || 0, 0, 160);
        } else {
          next.width = Math.max(12, Number(next.width) || 12);
          next.height = Math.max(2, Number(next.height) || 2);
        }
        next.rotation = Number(next.rotation) || 0;
        return next;
      });
      updateLayers(nextLayers, {}, commit);
    },
    [layers, template.width, template.height, updateLayers]
  );

  const updateMultipleLayers = useCallback(
    (
      updatesById: Record<string, Partial<EditorLayer>>,
      commit = true
    ) => {
      const nextLayers = layers.map((layer) => {
        const updates = updatesById[layer.id];
        if (!updates) return layer;
        const next = { ...layer, ...updates };
        if (next.type === "slot") {
          next.x = clamp(Number(next.x) || 0, 0, template.width - 60);
          next.y = clamp(Number(next.y) || 0, 0, template.height - 60);
          next.width = clamp(
            Number(next.width) || 60,
            60,
            template.width - next.x
          );
          next.height = clamp(
            Number(next.height) || 60,
            60,
            template.height - next.y
          );
          next.radius = clamp(Number(next.radius) || 0, 0, 160);
        } else {
          next.width = Math.max(12, Number(next.width) || 12);
          next.height = Math.max(2, Number(next.height) || 2);
        }
        next.rotation = Number(next.rotation) || 0;
        return next;
      });
      updateLayers(nextLayers, {}, commit);
    },
    [layers, template.width, template.height, updateLayers]
  );

  const deleteLayer = useCallback(
    (layerIds: string | string[]) => {
      const idsToDelete = Array.isArray(layerIds) ? layerIds : [layerIds];
      const nextLayers = layers.filter(
        (layer) => !idsToDelete.includes(layer.id)
      );
      updateLayers(nextLayers);
      const remaining = selectedLayerIds.filter(
        (id) => !idsToDelete.includes(id)
      );
      setSelection(
        remaining.length > 0
          ? remaining
          : nextLayers[0]?.id
            ? [nextLayers[0].id]
            : []
      );
    },
    [layers, selectedLayerIds, updateLayers, setSelection]
  );

  const duplicateLayer = useCallback(() => {
    const targets = layers.filter((l) => selectedLayerIds.includes(l.id));
    if (targets.length === 0) return;
    const copies = targets.map((tLayer) => ({
      ...tLayer,
      id: uid(),
      name: `${tLayer.name} Copy`,
      x: clamp(tLayer.x + 24, 0, Math.max(0, template.width - tLayer.width)),
      y: clamp(tLayer.y + 24, 0, Math.max(0, template.height - tLayer.height)),
    }));
    updateLayers([...layers, ...copies]);
    setSelection(copies.map((c) => c.id));
  }, [
    layers,
    selectedLayerIds,
    template.width,
    template.height,
    updateLayers,
    setSelection,
  ]);

  const moveLayer = useCallback(
    (direction: number) => {
      const index = layers.findIndex((l) => l.id === selectedSlotId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= layers.length) return;
      const nextLayers = [...layers];
      const [moved] = nextLayers.splice(index, 1);
      nextLayers.splice(nextIndex, 0, moved);
      updateLayers(nextLayers);
    },
    [layers, selectedSlotId, updateLayers]
  );

  const reorderLayers = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
      const nextLayers = [...layers];
      const [moved] = nextLayers.splice(fromIndex, 1);
      nextLayers.splice(toIndex, 0, moved);
      updateLayers(nextLayers);
    },
    [layers, updateLayers]
  );

  const sendLayerEdge = useCallback(
    (toFront: boolean) => {
      if (!selectedSlotId) return;
      const index = layers.findIndex((l) => l.id === selectedSlotId);
      if (index < 0) return;
      const nextLayers = [...layers];
      const [moved] = nextLayers.splice(index, 1);
      if (toFront) nextLayers.push(moved);
      else nextLayers.unshift(moved);
      updateLayers(nextLayers);
    },
    [layers, selectedSlotId, updateLayers]
  );

  const copySelectedLayers = useCallback(() => {
    const targets = layers.filter((l) => selectedLayerIds.includes(l.id));
    if (targets.length === 0) return;
    clipboardRef.current = JSON.parse(JSON.stringify(targets));
    setHasClipboard(true);
    showToast(`${targets.length} layer disalin`, "info");
  }, [layers, selectedLayerIds]);

  const pasteClipboardLayers = useCallback(() => {
    if (!clipboardRef.current.length) return;
    const cloneWithNewIds = (l: EditorLayer): EditorLayer => ({
      ...l,
      id: uid(),
      children: Array.isArray(l.children)
        ? l.children.map(cloneWithNewIds)
        : undefined,
    });
    const copies = clipboardRef.current.map((item) => {
      const cloned = cloneWithNewIds(item);
      return {
        ...cloned,
        name: `${cloned.name} Copy`,
        x: clamp(cloned.x + 24, 0, Math.max(0, template.width - cloned.width)),
        y: clamp(
          cloned.y + 24,
          0,
          Math.max(0, template.height - cloned.height)
        ),
      };
    });
    updateLayers([...layers, ...copies]);
    setSelection(copies.map((c) => c.id));
  }, [layers, template.width, template.height, updateLayers, setSelection]);

  const groupSelectedLayers = useCallback(() => {
    const result = groupLayers(layers, selectedLayerIds, uid);
    if (!result) return;
    updateLayers(result.layers);
    setSelection([result.groupId]);
  }, [layers, selectedLayerIds, updateLayers, setSelection]);

  const ungroupSelectedLayer = useCallback(
    (targetId = selectedLayerIds[0]) => {
      if (!targetId) return;
      const result = ungroupLayer(layers, targetId);
      if (!result) return;
      updateLayers(result.layers);
      setSelection(result.childIds);
    },
    [layers, selectedLayerIds, updateLayers, setSelection]
  );

  const flipSelectedLayers = useCallback(
    (axis: "x" | "y") => {
      const prop = axis === "x" ? "flipX" : "flipY";
      const updatesById: Record<string, Partial<EditorLayer>> = {};
      for (const l of layers) {
        if (selectedLayerIds.includes(l.id)) {
          updatesById[l.id] = { [prop]: !l[prop] };
        }
      }
      if (Object.keys(updatesById).length > 0) {
        updateMultipleLayers(updatesById);
      }
    },
    [layers, selectedLayerIds, updateMultipleLayers]
  );

  const alignSelectedLayers = useCallback(
    (mode: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => {
      const targets = layers.filter(
        (l) => selectedLayerIds.includes(l.id) && !l.locked
      );
      if (targets.length < 2) return;
      const minX = Math.min(...targets.map((l) => l.x));
      const minY = Math.min(...targets.map((l) => l.y));
      const maxX = Math.max(...targets.map((l) => l.x + l.width));
      const maxY = Math.max(...targets.map((l) => l.y + l.height));
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;

      const updatesById: Record<string, Partial<EditorLayer>> = {};
      for (const l of targets) {
        if (mode === "left") updatesById[l.id] = { x: minX };
        else if (mode === "right") updatesById[l.id] = { x: maxX - l.width };
        else if (mode === "centerH")
          updatesById[l.id] = { x: Math.round(centerX - l.width / 2) };
        else if (mode === "top") updatesById[l.id] = { y: minY };
        else if (mode === "bottom") updatesById[l.id] = { y: maxY - l.height };
        else if (mode === "centerV")
          updatesById[l.id] = { y: Math.round(centerY - l.height / 2) };
      }
      updateMultipleLayers(updatesById);
    },
    [layers, selectedLayerIds, updateMultipleLayers]
  );

  const changeCanvasPreset = useCallback(
    (presetId: string) => {
      const preset = getCanvasPreset(presetId);
      const targetDpi = preset.dpi || 300;
      const newWidth = Math.round((preset.mmWidth / 25.4) * targetDpi);
      const newHeight = Math.round((preset.mmHeight / 25.4) * targetDpi);
      const previousWidth = template.width || preset.width;
      const previousHeight = template.height || preset.height;
      const scaleX = newWidth / previousWidth;
      const scaleY = newHeight / previousHeight;

      const nextLayers = layers.map((layer) => ({
        ...layer,
        x: Math.round(layer.x * scaleX),
        y: Math.round(layer.y * scaleY),
        width: Math.max(
          layer.type === "slot" ? 60 : 12,
          Math.round(layer.width * scaleX)
        ),
        height: Math.max(
          layer.type === "slot" ? 60 : 4,
          Math.round(layer.height * scaleY)
        ),
      }));

      updateLayers(nextLayers, {
        presetId: preset.id,
        dpi: targetDpi,
        width: newWidth,
        height: newHeight,
      });
      setPan({ x: 0, y: 0 });
    },
    [template.width, template.height, layers, updateLayers, setPan]
  );

  const applyAiResult = useCallback(
    (
      nextTemplate: EditorTemplate,
      result: {
        slots: EditorTemplate["slots"];
        mode: "detected" | "fallback";
        message: string;
      }
    ) => {
      const decorative = hydrateLayersFromTemplate(nextTemplate).filter(
        (l) => l.type !== "slot"
      );
      const slotLayers: EditorLayer[] = result.slots.map((s) => ({
        ...s,
        name: s.name || "Slot",
        rotation: Number(s.rotation) || 0,
        type: "slot",
        opacity: 1,
        visible: true,
        locked: false,
      }));
      const nextLayers = [...slotLayers, ...decorative];
      updateTemplate({
        ...nextTemplate,
        layers: nextLayers,
        slots: result.slots,
      });
      setSelectedSlotId(result.slots[0]?.id || null);
      setSelectedLayerIds(result.slots[0]?.id ? [result.slots[0].id] : []);
      showToast(
        `${result.message} (${result.slots.length} slot)`,
        result.mode === "fallback" ? "warning" : "success"
      );
    },
    [updateTemplate, setSelectedSlotId]
  );

  const uploadFrameFile = useCallback(
    async (file: File) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        showToast("Harap unggah file PNG, WebP, atau JPG.", "error");
        return;
      }

      try {
        showToast("Mengompresi gambar frame...", "info");
        const compressedBlob = await compressToTransparentWebp(file, 2);
        const frameImage = await readFileAsDataUrl(compressedBlob);
        const frameSize = await readImageSize(frameImage);
        const preset = findBestPresetForFrame(frameSize);
        const nextTemplate: EditorTemplate = {
          ...template,
          frameImage,
          presetId: preset.id,
          dpi: preset.dpi,
          width: preset.width,
          height: preset.height,
        };
        setPan({ x: 0, y: 0 });
        const result = await analyzeFrameSlots(frameImage, nextTemplate);
        applyAiResult(nextTemplate, result);
      } catch {
        showToast("Gagal memproses gambar frame.", "error");
      }
    },
    [template, setPan, applyAiResult]
  );

  const handleImageLayerFile = useCallback(
    async (file: File, dropPoint: { x: number; y: number } | null = null) => {
      if (!file || !file.type.startsWith("image/")) return;
      try {
        const compressed = await compressToTransparentWebp(file, 2);
        const src = await readFileAsDataUrl(compressed);
        const size = await readImageSize(src);
        const maxDim = Math.min(template.width, template.height) * 0.45;
        const scale = Math.min(1, maxDim / Math.max(size.width, size.height));
        const w = Math.max(40, Math.round(size.width * scale));
        const h = Math.max(40, Math.round(size.height * scale));

        if (replacingImageLayerIdRef.current) {
          const targetId = replacingImageLayerIdRef.current;
          replacingImageLayerIdRef.current = null;
          updateLayer(targetId, { src, width: w, height: h });
        } else {
          const x = dropPoint
            ? Math.round(
                clamp(dropPoint.x - w / 2, 0, Math.max(0, template.width - w))
              )
            : Math.round((template.width - w) / 2);
          const y = dropPoint
            ? Math.round(
                clamp(dropPoint.y - h / 2, 0, Math.max(0, template.height - h))
              )
            : Math.round((template.height - h) / 2);
          addLayer("image", {
            src,
            width: w,
            height: h,
            x,
            y,
          });
          setActiveTool("select");
        }
      } catch {
        showToast("Gagal memuat gambar.", "error");
      }
    },
    [template.width, template.height, addLayer, updateLayer]
  );

  const matchSlots = useCallback(async () => {
    showToast("Menganalisis slot frame...", "info");
    const result = await analyzeFrameSlots(template.frameImage, template);
    applyAiResult(template, result);
  }, [template, applyAiResult]);

  const applyLayout = useCallback(
    (cols: number, rows: number, margin: number, gap: number, radius = 0) => {
      const slotLayers: EditorLayer[] = generateGridLayoutSlots(
        cols,
        rows,
        template.width,
        template.height,
        margin,
        gap,
        uid,
        radius
      ).map((s) => ({
        ...s,
        name: s.name || "Slot",
        rotation: Number(s.rotation) || 0,
        type: "slot",
        opacity: 1,
        visible: true,
        locked: false,
      }));
      const decorative = layers.filter((l) => l.type !== "slot");
      updateLayers([...slotLayers, ...decorative]);
      setSelection(slotLayers[0]?.id ? [slotLayers[0].id] : []);
      showToast(
        `Layout ${cols}×${rows} diterapkan (${slotLayers.length} slot)`,
        "success"
      );
    },
    [template.width, template.height, layers, updateLayers, setSelection]
  );

  const distributeSlots = useCallback(
    (axis: "h" | "v") => {
      const slotLayers = layers.filter((l) => l.type === "slot");
      if (slotLayers.length < 3) return;
      const distributed = distributeSlotsEvenly(slotLayers, axis);
      const map = new Map(distributed.map((s) => [s.id, s]));
      updateLayers(layers.map((l) => map.get(l.id) || l));
    },
    [layers, updateLayers]
  );

  const matchSlotSizes = useCallback(() => {
    const slotLayers = layers.filter((l) => l.type === "slot");
    if (slotLayers.length < 2) return;
    const refSlot =
      selectedLayer?.type === "slot" ? selectedLayer : slotLayers[0];
    const w = clamp(refSlot.width, 60, template.width);
    const h = clamp(refSlot.height, 60, template.height);
    const nextLayers = layers.map((l) =>
      l.type === "slot"
        ? {
            ...l,
            width: w,
            height: h,
            x: clamp(l.x, 0, template.width - w),
            y: clamp(l.y, 0, template.height - h),
          }
        : l
    );
    updateLayers(nextLayers);
    showToast(
      `Semua slot disamakan ke ${Math.round(w)}×${Math.round(h)}`,
      "success"
    );
  }, [layers, selectedLayer, template.width, template.height, updateLayers]);

  const applyCornerRadiusToAllSlots = useCallback(
    (nextRadius: number) => {
      const safeRadius = clamp(Number(nextRadius) || 0, 0, 160);
      const nextLayers = layers.map((l) =>
        l.type === "slot" ? { ...l, radius: safeRadius } : l
      );
      updateLayers(nextLayers);
    },
    [layers, updateLayers]
  );

  const persistTemplate = useCallback(
    async (
      targetTemplate: EditorTemplate,
      targetLayers: EditorLayer[],
      { showModal = true }: { showModal?: boolean } = {}
    ): Promise<EditorTemplate | null> => {
      const slots = syncSlotsFromLayers(targetLayers);
      if (slots.length === 0) {
        showToast("Tambahkan minimal 1 slot foto sebelum menyimpan.", "warning");
        return null;
      }

      setSaveStatus("saving");
      try {
        let frameImageToSave = targetTemplate.frameImage;
        if (
          hasDecorativeLayers(targetLayers) ||
          (targetTemplate.backgroundColor &&
            targetTemplate.backgroundColor !== "#ffffff")
        ) {
          frameImageToSave = await bakeDecorativeLayersToWebp(
            targetTemplate,
            targetLayers
          );
        }

        const isExisting =
          Boolean(targetTemplate.id) &&
          targetTemplate.id !== "default-template";

        const baseEndpoint =
          scope === "local" ? "/api/tenant/templates" : "/api/cloud-templates";
        const url = isExisting
          ? `${baseEndpoint}/${encodeURIComponent(targetTemplate.id)}`
          : baseEndpoint;
        const method = isExisting ? "PATCH" : "POST";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: targetTemplate.name,
            description: targetTemplate.description,
            preset_id: targetTemplate.presetId,
            dpi: targetTemplate.dpi,
            width: targetTemplate.width,
            height: targetTemplate.height,
            bleed: targetTemplate.bleed,
            background_color: targetTemplate.backgroundColor,
            slots,
            layers: targetLayers,
            frame_image_url: frameImageToSave || null,
            tags: targetTemplate.tags,
            theme: targetTemplate.theme,
            color_style: targetTemplate.colorStyle,
            is_active: targetTemplate.isActive,
            sync_mode: targetTemplate.syncMode,
            target_device_ids: targetTemplate.targetDeviceIds,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          template?: Record<string, unknown>;
          error?: string;
        };

        if (!res.ok || !data.template) {
          throw new Error(data.error || "Gagal menyimpan template.");
        }

        const saved = normalizeEditorTemplate({
          ...data.template,
          layers: targetLayers,
        });
        setTemplate(saved);
        setSaveStatus("saved");

        if (!isExisting && typeof window !== "undefined") {
          window.history.replaceState(
            null,
            "",
            `/dashboard/templates/editor?scope=${scope}&id=${encodeURIComponent(saved.id)}`
          );
        }

        showToast("Template berhasil disimpan!", "success");
        if (showModal) {
          setShowSaveSuccessModal(true);
        }
        return saved;
      } catch (err) {
        setSaveStatus("unsaved");
        showToast(
          err instanceof Error ? err.message : "Gagal menyimpan template.",
          "error"
        );
        return null;
      }
    },
    [scope, setTemplate]
  );

  const handleSave = useCallback(async () => {
    await persistTemplate(template, layers, { showModal: true });
  }, [persistTemplate, template, layers]);

  const handleSyncToKiosks = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/tenant/templates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        syncedDevices?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyinkronkan ke kiosk.");
      }
      showToast(
        `Perintah sinkronisasi dikirim ke ${data.syncedDevices ?? 0} perangkat kiosk.`,
        "success"
      );
      setShowSaveSuccessModal(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyinkronkan ke kiosk.",
        "error"
      );
    } finally {
      setSyncing(false);
    }
  }, []);

  const handleSaveAndSync = useCallback(async () => {
    const saved = await persistTemplate(template, layers, { showModal: false });
    if (saved) {
      await handleSyncToKiosks();
    }
  }, [persistTemplate, template, layers, handleSyncToKiosks]);

  // Keyboard shortcuts & image paste
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === "s") {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (mod && key === "c" && selectedLayerIds.length > 0) {
        e.preventDefault();
        copySelectedLayers();
        return;
      }
      if (mod && key === "v" && clipboardRef.current.length > 0) {
        e.preventDefault();
        pasteClipboardLayers();
        return;
      }
      if (mod && key === "g") {
        e.preventDefault();
        if (e.shiftKey && selectedLayer?.type === "group") {
          ungroupSelectedLayer(selectedLayer.id);
        } else if (selectedLayerIds.length >= 2) {
          groupSelectedLayers();
        }
        return;
      }
      if (mod && key === "d" && selectedLayerIds.length > 0) {
        e.preventDefault();
        duplicateLayer();
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedLayerIds.length > 0
      ) {
        e.preventDefault();
        deleteLayer(selectedLayerIds);
        return;
      }
      if (e.key === "Escape") {
        setActiveTool("select");
        setSelection([]);
        setContextMenu(null);
        return;
      }

      if (!mod && !e.altKey) {
        if (key === "v") {
          setActiveTool("select");
          return;
        }
        if (key === "s") {
          setActiveTool("slot");
          return;
        }
        if (key === "r") {
          setActiveTool("rect");
          return;
        }
        if (key === "o") {
          setActiveTool("ellipse");
          return;
        }
        if (key === "k") {
          setActiveTool("star");
          return;
        }
        if (key === "p") {
          setActiveTool("polygon");
          return;
        }
        if (key === "l") {
          setActiveTool("line");
          return;
        }
        if (key === "a") {
          setActiveTool("arrow");
          return;
        }
        if (key === "t") {
          setActiveTool("text");
          return;
        }
        if (key === "i") {
          replacingImageLayerIdRef.current = null;
          imageLayerRef.current?.click();
          return;
        }
        if (key === "h") {
          setActiveTool("hand");
          return;
        }
      }

      if (
        selectedLayerIds.length > 0 &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx =
          e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy =
          e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        const updatesById: Record<string, Partial<EditorLayer>> = {};
        for (const l of layers) {
          if (selectedLayerIds.includes(l.id) && !l.locked) {
            updatesById[l.id] = { x: l.x + dx, y: l.y + dy };
          }
        }
        if (Object.keys(updatesById).length > 0) {
          updateMultipleLayers(updatesById);
        }
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleImageLayerFile(file);
            return;
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("paste", handlePaste);
    };
  }, [
    undo,
    redo,
    handleSave,
    copySelectedLayers,
    pasteClipboardLayers,
    groupSelectedLayers,
    ungroupSelectedLayer,
    duplicateLayer,
    deleteLayer,
    selectedLayer,
    selectedLayerIds,
    layers,
    setSelection,
    updateMultipleLayers,
    handleImageLayerFile,
  ]);

  return (
    <div className="ibooth-editor-root">
      <EditorToolbar
        scope={scope}
        templateName={template.name}
        width={template.width}
        height={template.height}
        presetName={selectedPreset.name}
        saveStatus={saveStatus}
        pastCount={pastTemplates.length}
        futureCount={futureTemplates.length}
        onBack={() =>
          router.push(
            scope === "cloud"
              ? "/dashboard/templates?tab=cloud"
              : "/dashboard/templates"
          )
        }
        onNewTemplate={() => setIsWizardOpen(true)}
        onSave={handleSave}
        onSaveAndSync={scope === "local" ? handleSaveAndSync : undefined}
        onUploadFrame={() => frameRef.current?.click()}
        onUndo={undo}
        onRedo={redo}
        syncing={syncing}
      />

      <div className="editor-layout">
        <TemplateSettingsPanel
          scope={scope}
          devices={devices}
          template={template}
          layers={layers}
          selectedLayerIds={selectedLayerIds}
          selectedPreset={selectedPreset}
          frameInputRef={frameRef}
          onSelectLayer={selectLayer}
          onAddSlot={() => addLayer("slot")}
          onReorderLayers={reorderLayers}
          onUpdateLayer={updateLayer}
          onDeleteLayer={deleteLayer}
          onUpdateTemplate={updateTemplate}
          onChangePreset={changeCanvasPreset}
          onUploadFrameFile={uploadFrameFile}
          onMatchSlots={matchSlots}
          onContextMenu={setContextMenu}
        />

        <EditorCanvas
          template={template}
          layers={layers}
          selectedLayerIds={selectedLayerIds}
          activeTool={activeTool}
          zoom={zoom}
          pan={pan}
          theme={theme}
          setZoom={setZoom}
          setPan={setPan}
          setActiveTool={setActiveTool}
          onSelectLayer={selectLayer}
          onSelectMany={setSelection}
          onAddLayer={addLayer}
          onUpdateLayer={updateLayer}
          onUpdateMultipleLayers={updateMultipleLayers}
          onPickImageLayer={() => {
            replacingImageLayerIdRef.current = null;
            imageLayerRef.current?.click();
          }}
          onDropImageLayer={handleImageLayerFile}
          onContextMenu={setContextMenu}
        />

        <SlotsAndInspectorPanel
          template={template}
          layers={layers}
          selectedLayer={selectedLayer}
          selectedLayers={layers.filter((l) =>
            selectedLayerIds.includes(l.id)
          )}
          onDuplicateLayer={duplicateLayer}
          onMoveLayer={moveLayer}
          onUpdateLayer={updateLayer}
          onDeleteLayer={deleteLayer}
          onReplaceImageLayer={(layerId) => {
            replacingImageLayerIdRef.current = layerId;
            imageLayerRef.current?.click();
          }}
          onGroupSelected={groupSelectedLayers}
          onUngroupSelected={ungroupSelectedLayer}
          onFlipSelected={flipSelectedLayers}
          onAlignSelected={alignSelectedLayers}
          onApplyLayout={applyLayout}
          onDistributeSlots={distributeSlots}
          onMatchSlotSizes={matchSlotSizes}
          onApplyCornerRadiusAll={applyCornerRadiusToAllSlots}
        />
      </div>

      <EditorContextMenu
        menu={contextMenu}
        selectedCount={selectedLayerIds.length}
        targetLayer={
          contextMenu?.layerId
            ? layers.find((l) => l.id === contextMenu.layerId) || null
            : selectedLayer
        }
        hasClipboard={hasClipboard}
        onClose={() => setContextMenu(null)}
        onCopy={copySelectedLayers}
        onPaste={pasteClipboardLayers}
        onDuplicate={duplicateLayer}
        onBringToFront={() => sendLayerEdge(true)}
        onBringForward={() => moveLayer(1)}
        onSendBackward={() => moveLayer(-1)}
        onSendToBack={() => sendLayerEdge(false)}
        onGroup={groupSelectedLayers}
        onUngroup={() =>
          ungroupSelectedLayer(contextMenu?.layerId || selectedLayerIds[0])
        }
        onFlipH={() => flipSelectedLayers("x")}
        onFlipV={() => flipSelectedLayers("y")}
        onToggleLock={(l) => updateLayer(l.id, { locked: !l.locked })}
        onToggleVisible={(l) =>
          updateLayer(l.id, { visible: l.visible === false })
        }
        onDelete={() => deleteLayer(selectedLayerIds)}
      />

      <input
        ref={imageLayerRef}
        className="hidden-file"
        type="file"
        accept="image/png,image/webp,image/jpeg,image/svg+xml"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImageLayerFile(file);
          e.target.value = "";
        }}
      />

      <SaveSuccessModal
        isOpen={showSaveSuccessModal}
        scope={scope}
        onContinue={() => setShowSaveSuccessModal(false)}
        onGoTemplates={() =>
          router.push(
            scope === "cloud"
              ? "/dashboard/templates?tab=cloud"
              : "/dashboard/templates"
          )
        }
        onSyncKiosk={scope === "local" ? handleSyncToKiosks : undefined}
        syncing={syncing}
      />

      <TemplateCreationWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onOpenAdvanced={(initial) => {
          const next = initial || createDefaultEditorTemplate();
          setTemplate(next);
          setSelectedSlotId(next.slots[0]?.id || null);
          setSelectedLayerIds(next.slots[0]?.id ? [next.slots[0].id] : []);
          setSaveStatus("unsaved");
        }}
        onSaveQuick={async (quickTpl) => {
          await persistTemplate(quickTpl, hydrateLayersFromTemplate(quickTpl), {
            showModal: true,
          });
        }}
      />
    </div>
  );
}
