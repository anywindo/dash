import { uid } from "./editorStore";
import type { TemplateSlot } from "@/types/database";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);
const MAX_DETECTED_SLOTS = 24;
const SLOT_BLEED_PX = 4;
const ALPHA_CUTOUT_THRESHOLD = 128;
const MIN_SLOT_SIZE = 60;

interface CandidateBox {
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
  fillRatio: number;
  score: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

export function createFallbackSlots(template: {
  width: number;
  height: number;
}): TemplateSlot[] {
  const marginX = Math.round(template.width * 0.075);
  const top = Math.round(template.height * 0.045);
  const columnGap = Math.round(template.width * 0.055);
  const rowGap = Math.round(template.height * 0.021);
  const footer = Math.round(template.height * 0.07);
  const slotWidth = Math.floor((template.width - marginX * 2 - columnGap) / 2);
  const slotHeight = Math.floor(
    (template.height - top - footer - rowGap * 2) / 3
  );

  return Array.from({ length: 6 }, (_, index) => {
    const column = index < 3 ? 0 : 1;
    const row = index % 3;
    return {
      id: uid(),
      name: `Slot ${index + 1}`,
      x: marginX + column * (slotWidth + columnGap),
      y: top + row * (slotHeight + rowGap),
      width: slotWidth,
      height: slotHeight,
      rotation: 0,
      radius: 0,
      fit: "cover",
      mirror: true,
    };
  });
}

function luminance(r: number, g: number, b: number) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hasMeaningfulTransparency(
  data: Uint8ClampedArray,
  width: number,
  height: number
) {
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 40000)));
  let transparent = 0;
  let total = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      if (data[(y * width + x) * 4 + 3] < ALPHA_CUTOUT_THRESHOLD) {
        transparent += 1;
      }
      total += 1;
    }
  }

  const ratio = total ? transparent / total : 0;
  return ratio >= 0.005 && ratio <= 0.96;
}

function isAlphaOpen(data: Uint8ClampedArray, index: number) {
  return data[index + 3] < ALPHA_CUTOUT_THRESHOLD;
}

function isBrightOpen(data: Uint8ClampedArray, index: number) {
  const r = data[index];
  const g = data[index + 1];
  const b = data[index + 2];
  const luma = luminance(r, g, b);
  const saturation = Math.max(r, g, b) - Math.min(r, g, b);
  return luma > 246 && saturation < 16;
}

function buildPixelMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  step: number,
  predicate: (data: Uint8ClampedArray, idx: number) => boolean
) {
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const open = new Uint8Array(cols * rows);

  for (let gy = 0; gy < rows; gy += 1) {
    const py = Math.min(height - 1, gy * step);
    const rowOffset = py * width;
    const maskRowOffset = gy * cols;
    for (let gx = 0; gx < cols; gx += 1) {
      const px = Math.min(width - 1, gx * step);
      open[maskRowOffset + gx] = predicate(data, (rowOffset + px) * 4) ? 1 : 0;
    }
  }

  return { open, cols, rows, step };
}

function refineBoxEdges(
  box: CandidateBox,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  predicate: (data: Uint8ClampedArray, idx: number) => boolean,
  searchRadius: number
): CandidateBox {
  const x0 = Math.max(0, box.x - searchRadius);
  const y0 = Math.max(0, box.y - searchRadius);
  const x1 = Math.min(width - 1, box.x + box.width - 1 + searchRadius);
  const y1 = Math.min(height - 1, box.y + box.height - 1 + searchRadius);

  const rowHasOpen = (py: number, fromX: number, toX: number) => {
    const rowOffset = py * width;
    for (let px = fromX; px <= toX; px += 1) {
      if (predicate(data, (rowOffset + px) * 4)) return true;
    }
    return false;
  };

  const colHasOpen = (px: number, fromY: number, toY: number) => {
    for (let py = fromY; py <= toY; py += 1) {
      if (predicate(data, (py * width + px) * 4)) return true;
    }
    return false;
  };

  const innerX0 = Math.max(0, box.x);
  const innerX1 = Math.min(width - 1, box.x + box.width - 1);
  const innerY0 = Math.max(0, box.y);
  const innerY1 = Math.min(height - 1, box.y + box.height - 1);

  let top = innerY0;
  for (let py = y0; py <= innerY1; py += 1) {
    if (rowHasOpen(py, innerX0, innerX1)) {
      top = py;
      break;
    }
  }

  let bottom = innerY1;
  for (let py = y1; py >= top; py -= 1) {
    if (rowHasOpen(py, innerX0, innerX1)) {
      bottom = py;
      break;
    }
  }

  let left = innerX0;
  for (let px = x0; px <= innerX1; px += 1) {
    if (colHasOpen(px, top, bottom)) {
      left = px;
      break;
    }
  }

  let right = innerX1;
  for (let px = x1; px >= left; px -= 1) {
    if (colHasOpen(px, top, bottom)) {
      right = px;
      break;
    }
  }

  return {
    ...box,
    x: left,
    y: top,
    width: Math.max(1, right - left + 1),
    height: Math.max(1, bottom - top + 1),
  };
}

function collectBoxes(
  mask: { open: Uint8Array; cols: number; rows: number; step: number },
  template: { width: number; height: number },
  { minFillRatio = 0.45 } = {}
): CandidateBox[] {
  const { open, cols, rows, step } = mask;
  const seen = new Uint8Array(cols * rows);
  const queue = new Int32Array(cols * rows);
  const boxes: CandidateBox[] = [];
  const minArea = template.width * template.height * 0.01;
  const maxArea = template.width * template.height * 0.78;
  const minWidth = template.width * 0.1;
  const minHeight = template.height * 0.045;

  for (let sy = 1; sy < rows - 1; sy += 1) {
    const rowOffset = sy * cols;
    for (let sx = 1; sx < cols - 1; sx += 1) {
      const start = rowOffset + sx;
      if (!open[start] || seen[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      seen[start] = 1;

      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;
      let count = 0;
      let touchesEdge = false;

      while (head < tail) {
        const current = queue[head++];
        const cx = current % cols;
        const cy = (current - cx) / cols;
        count += 1;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx === 0 || cy === 0 || cx === cols - 1 || cy === rows - 1) {
          touchesEdge = true;
        }

        if (cx + 1 < cols) {
          const right = current + 1;
          if (open[right] && !seen[right]) {
            seen[right] = 1;
            queue[tail++] = right;
          }
        }
        if (cx - 1 >= 0) {
          const left = current - 1;
          if (open[left] && !seen[left]) {
            seen[left] = 1;
            queue[tail++] = left;
          }
        }
        if (cy + 1 < rows) {
          const down = current + cols;
          if (open[down] && !seen[down]) {
            seen[down] = 1;
            queue[tail++] = down;
          }
        }
        if (cy - 1 >= 0) {
          const up = current - cols;
          if (open[up] && !seen[up]) {
            seen[up] = 1;
            queue[tail++] = up;
          }
        }
      }

      const x = minX * step;
      const y = minY * step;
      const width = Math.min(template.width - x, (maxX - minX + 1) * step);
      const height = Math.min(template.height - y, (maxY - minY + 1) * step);
      const area = count * step * step;
      const fillRatio = area / Math.max(1, width * height);
      const aspect = width / Math.max(1, height);

      if (
        touchesEdge &&
        (fillRatio < 0.72 || area > template.width * template.height * 0.5)
      ) {
        continue;
      }

      if (
        area >= minArea &&
        area <= maxArea &&
        width >= minWidth &&
        height >= minHeight &&
        aspect >= 0.4 &&
        aspect <= 2.8 &&
        fillRatio >= minFillRatio
      ) {
        boxes.push({
          x,
          y,
          width,
          height,
          area,
          fillRatio,
          score: area * fillRatio,
        });
      }
    }
  }

  return boxes;
}

function overlapRatio(a: CandidateBox, b: CandidateBox) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const overlap = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const smaller = Math.min(a.width * a.height, b.width * b.height);
  return smaller ? overlap / smaller : 0;
}

function mergeCandidates(candidates: CandidateBox[]): CandidateBox[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const merged: CandidateBox[] = [];

  for (const candidate of sorted) {
    if (merged.some((box) => overlapRatio(box, candidate) > 0.45)) continue;
    merged.push(candidate);
  }

  return merged;
}

function sortBoxesForSlotPattern(boxes: CandidateBox[]): CandidateBox[] {
  if (boxes.length <= 1) return [...boxes];

  const avgHeight =
    boxes.reduce((sum, box) => sum + box.height, 0) / boxes.length;
  const rowTolerance = avgHeight * 0.4;

  if (boxes.length >= 4 && boxes.length % 2 === 0) {
    const sortedByX = [...boxes].sort(
      (a, b) => a.x + a.width / 2 - (b.x + b.width / 2)
    );
    const mid = sortedByX.length / 2;
    const left = sortedByX.slice(0, mid);
    const right = sortedByX.slice(mid);
    const leftMaxRight = Math.max(...left.map((b) => b.x + b.width));
    const rightMinLeft = Math.min(...right.map((b) => b.x));
    const leftSpread =
      Math.max(...left.map((b) => b.x + b.width / 2)) -
      Math.min(...left.map((b) => b.x + b.width / 2));
    const rightSpread =
      Math.max(...right.map((b) => b.x + b.width / 2)) -
      Math.min(...right.map((b) => b.x + b.width / 2));
    const avgWidth =
      boxes.reduce((sum, box) => sum + box.width, 0) / boxes.length;

    if (
      rightMinLeft >= leftMaxRight - avgWidth * 0.15 &&
      leftSpread < avgWidth * 0.5 &&
      rightSpread < avgWidth * 0.5
    ) {
      return [
        ...left.sort((a, b) => a.y - b.y),
        ...right.sort((a, b) => a.y - b.y),
      ];
    }
  }

  return [...boxes].sort((a, b) => {
    const ay = a.y + a.height / 2;
    const by = b.y + b.height / 2;
    if (Math.abs(ay - by) > rowTolerance) return ay - by;
    return a.x - b.x;
  });
}

function boxesToSlots(
  boxes: CandidateBox[],
  template: { width: number; height: number }
): TemplateSlot[] {
  return sortBoxesForSlotPattern(boxes).map((box, index) => {
    const x = clamp(
      Math.round(box.x - SLOT_BLEED_PX),
      0,
      Math.max(0, template.width - MIN_SLOT_SIZE)
    );
    const y = clamp(
      Math.round(box.y - SLOT_BLEED_PX),
      0,
      Math.max(0, template.height - MIN_SLOT_SIZE)
    );
    const right = clamp(
      Math.round(box.x + box.width + SLOT_BLEED_PX),
      Math.min(template.width, x + MIN_SLOT_SIZE),
      template.width
    );
    const bottom = clamp(
      Math.round(box.y + box.height + SLOT_BLEED_PX),
      Math.min(template.height, y + MIN_SLOT_SIZE),
      template.height
    );
    return {
      id: uid(),
      name: `Slot ${index + 1}`,
      x,
      y,
      width: right - x,
      height: bottom - y,
      rotation: 0,
      radius: 0,
      fit: "cover",
      mirror: true,
    };
  });
}

export function detectFrameSlotsFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): CandidateBox[] {
  const template = { width, height };
  const maxDim = Math.max(width, height);
  const step = maxDim <= 1800 ? 1 : Math.ceil(maxDim / 1800);

  let boxes: CandidateBox[] = [];

  if (hasMeaningfulTransparency(data, width, height)) {
    const alphaMask = buildPixelMask(data, width, height, step, isAlphaOpen);
    const alphaBoxes = collectBoxes(alphaMask, template, { minFillRatio: 0.45 });
    if (alphaBoxes.length > 0) {
      const refined =
        step > 1
          ? alphaBoxes.map((box) =>
              refineBoxEdges(box, data, width, height, isAlphaOpen, step)
            )
          : alphaBoxes;
      boxes = mergeCandidates(refined);
    }
  }

  if (boxes.length === 0) {
    const brightMask = buildPixelMask(data, width, height, step, isBrightOpen);
    const brightBoxes = collectBoxes(brightMask, template, {
      minFillRatio: 0.55,
    });
    if (brightBoxes.length > 0) {
      const refined =
        step > 1
          ? brightBoxes.map((box) =>
              refineBoxEdges(box, data, width, height, isBrightOpen, step)
            )
          : brightBoxes;
      boxes = mergeCandidates(refined);
    }
  }

  return boxes.sort((a, b) => b.score - a.score).slice(0, MAX_DETECTED_SLOTS);
}

export async function analyzeFrameSlots(
  frameImage: string | null | undefined,
  template: { width: number; height: number }
): Promise<{
  slots: TemplateSlot[];
  confidence: number;
  mode: "detected" | "fallback";
  message: string;
}> {
  if (!frameImage) {
    return {
      slots: createFallbackSlots(template),
      confidence: 0.35,
      mode: "fallback",
      message: "Tidak ada gambar frame, menggunakan layout standar.",
    };
  }

  const image = await loadImage(frameImage);
  const canvas = document.createElement("canvas");
  canvas.width = template.width;
  canvas.height = template.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return {
      slots: createFallbackSlots(template),
      confidence: 0.35,
      mode: "fallback",
      message: "Canvas tidak tersedia, menggunakan layout standar.",
    };
  }
  context.drawImage(image, 0, 0, template.width, template.height);
  const { data } = context.getImageData(0, 0, template.width, template.height);

  const boxes = detectFrameSlotsFromImageData(
    data,
    template.width,
    template.height
  );

  if (boxes.length < 1) {
    return {
      slots: createFallbackSlots(template),
      confidence: 0.35,
      mode: "fallback",
      message:
        "Area transparan tidak terdeteksi jelas, menggunakan layout standar.",
    };
  }

  const slots = boxesToSlots(boxes, template);
  const averageFill =
    boxes.reduce((sum, box) => sum + box.fillRatio, 0) / boxes.length;
  const confidence = clamp(
    0.52 + Math.min(slots.length, 4) * 0.08 + averageFill * 0.18,
    0.55,
    0.96
  );

  return {
    mode: "detected",
    slots,
    confidence,
    message: `Terdeteksi ${slots.length} slot dari frame yang diunggah.`,
  };
}
