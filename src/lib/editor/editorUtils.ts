import { CANVAS_PRESETS, type CanvasPreset } from "@/lib/templates";
import type { TemplateSlot } from "@/types/database";

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function readImageSize(
  src: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = reject;
    image.src = src;
  });
}

export function findBestPresetForFrame(frameSize: {
  width: number;
  height: number;
}): CanvasPreset {
  const frameRatio = frameSize.width / frameSize.height;
  return CANVAS_PRESETS.map((preset) => {
    const presetRatio = preset.width / preset.height;
    const ratioScore = Math.abs(frameRatio - presetRatio);
    const dimensionScore =
      Math.abs(frameSize.width - preset.width) / preset.width +
      Math.abs(frameSize.height - preset.height) / preset.height;
    return { preset, score: ratioScore + dimensionScore * 0.08 };
  }).sort((a, b) => a.score - b.score)[0].preset;
}

export interface SnapGuide {
  orientation: "v" | "h";
  pos: number;
}

export function computeSnapResult(
  movingRect: { x: number; y: number; width: number; height: number },
  otherSlots: Array<{ x: number; y: number; width: number; height: number }>,
  canvasWidth: number,
  canvasHeight: number,
  userGuides: SnapGuide[] = [],
  threshold = 6
): { x: number; y: number; guides: SnapGuide[] } {
  const candidateX = [0, canvasWidth / 2, canvasWidth];
  const candidateY = [0, canvasHeight / 2, canvasHeight];

  for (const s of otherSlots) {
    candidateX.push(s.x, s.x + s.width / 2, s.x + s.width);
    candidateY.push(s.y, s.y + s.height / 2, s.y + s.height);
  }

  for (const g of userGuides) {
    if (g.orientation === "v") candidateX.push(g.pos);
    else if (g.orientation === "h") candidateY.push(g.pos);
  }

  let bestX: { dist: number; delta: number; pos: number | null } = {
    dist: threshold + 1,
    delta: 0,
    pos: null,
  };
  const xAnchors = [
    { val: movingRect.x },
    { val: movingRect.x + movingRect.width / 2 },
    { val: movingRect.x + movingRect.width },
  ];

  for (const anchor of xAnchors) {
    for (const target of candidateX) {
      const dist = Math.abs(target - anchor.val);
      if (dist <= threshold && dist < bestX.dist) {
        bestX = { dist, delta: target - anchor.val, pos: target };
      }
    }
  }

  let bestY: { dist: number; delta: number; pos: number | null } = {
    dist: threshold + 1,
    delta: 0,
    pos: null,
  };
  const yAnchors = [
    { val: movingRect.y },
    { val: movingRect.y + movingRect.height / 2 },
    { val: movingRect.y + movingRect.height },
  ];

  for (const anchor of yAnchors) {
    for (const target of candidateY) {
      const dist = Math.abs(target - anchor.val);
      if (dist <= threshold && dist < bestY.dist) {
        bestY = { dist, delta: target - anchor.val, pos: target };
      }
    }
  }

  const nextX = clamp(
    movingRect.x + bestX.delta,
    0,
    canvasWidth - movingRect.width
  );
  const nextY = clamp(
    movingRect.y + bestY.delta,
    0,
    canvasHeight - movingRect.height
  );

  const guides: SnapGuide[] = [];
  if (bestX.pos !== null) {
    guides.push({ orientation: "v", pos: bestX.pos });
  }
  if (bestY.pos !== null) {
    guides.push({ orientation: "h", pos: bestY.pos });
  }

  return { x: nextX, y: nextY, guides };
}

export const LAYOUT_PRESETS = [
  { id: "1x3", label: "1×3", cols: 1, rows: 3 },
  { id: "1x4", label: "1×4", cols: 1, rows: 4 },
  { id: "2x2", label: "2×2", cols: 2, rows: 2 },
  { id: "2x3", label: "2×3", cols: 2, rows: 3 },
  { id: "2x4", label: "2×4", cols: 2, rows: 4 },
] as const;

export function generateGridLayoutSlots(
  cols: number,
  rows: number,
  canvasWidth: number,
  canvasHeight: number,
  margin = 48,
  gap = 24,
  uidFn: () => string,
  radius = 0
): TemplateSlot[] {
  const safeMargin = clamp(
    Number(margin) || 0,
    0,
    Math.floor(Math.min(canvasWidth, canvasHeight) / 3)
  );
  const safeGap = clamp(Number(gap) || 0, 0, 200);
  const safeRadius = clamp(Number(radius) || 0, 0, 160);
  const slotWidth = Math.max(
    60,
    Math.floor((canvasWidth - safeMargin * 2 - safeGap * (cols - 1)) / cols)
  );
  const slotHeight = Math.max(
    60,
    Math.floor((canvasHeight - safeMargin * 2 - safeGap * (rows - 1)) / rows)
  );

  const coords: Array<{ c: number; r: number }> = [];
  if (cols === 2 && rows >= 3) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        coords.push({ c, r });
      }
    }
  } else {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        coords.push({ c, r });
      }
    }
  }

  return coords.map(({ c, r }, index) => ({
    id: uidFn(),
    name: `Slot ${index + 1}`,
    x: clamp(safeMargin + c * (slotWidth + safeGap), 0, canvasWidth - 60),
    y: clamp(safeMargin + r * (slotHeight + safeGap), 0, canvasHeight - 60),
    width: Math.min(slotWidth, canvasWidth),
    height: Math.min(slotHeight, canvasHeight),
    rotation: 0,
    radius: safeRadius,
    fit: "cover",
  }));
}

export function distributeSlotsEvenly<
  T extends { x: number; y: number; width: number; height: number }
>(slots: T[], axis: "h" | "v"): T[] {
  if (!slots || slots.length < 3) return slots;

  const posKey = axis === "h" ? "x" : "y";
  const sizeKey = axis === "h" ? "width" : "height";

  const indexed = slots
    .map((slot, idx) => ({ idx, slot }))
    .sort((a, b) => a.slot[posKey] - b.slot[posKey]);

  const firstStart = indexed[0].slot[posKey];
  const lastEnd =
    indexed[indexed.length - 1].slot[posKey] +
    indexed[indexed.length - 1].slot[sizeKey];
  const totalItemSize = indexed.reduce(
    (sum, item) => sum + item.slot[sizeKey],
    0
  );
  const gap = (lastEnd - firstStart - totalItemSize) / (indexed.length - 1);

  const next = [...slots];
  let cursor = firstStart + indexed[0].slot[sizeKey] + gap;
  for (let i = 1; i < indexed.length - 1; i++) {
    const { idx, slot } = indexed[i];
    next[idx] = { ...slot, [posKey]: Math.round(cursor) };
    cursor += slot[sizeKey] + gap;
  }

  return next;
}
