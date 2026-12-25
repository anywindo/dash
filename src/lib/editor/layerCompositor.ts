import { compressToTransparentWebp } from "./compressor";
import { readFileAsDataUrl } from "./editorUtils";
import { getGradientPoints } from "./layerModel";
import type { EditorLayer, EditorTemplate } from "./editorStore";

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(Math.max(0, r || 0), w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  numPoints: number,
  outerR: number,
  innerR: number
) {
  const pts = Math.max(3, numPoints || 5);
  ctx.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / pts - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sides: number,
  r: number
) {
  const n = Math.max(3, sides || 6);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function applyFillStyle(ctx: CanvasRenderingContext2D, layer: EditorLayer) {
  if (layer.fillType === "gradient") {
    const { start, end } = getGradientPoints(
      layer.width,
      layer.height,
      layer.gradientAngle ?? 45
    );
    const grad = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
    grad.addColorStop(0, layer.gradientColor1 || "#6366f1");
    grad.addColorStop(1, layer.gradientColor2 || "#ec4899");
    ctx.fillStyle = grad;
    return true;
  }
  if (layer.fill) {
    ctx.fillStyle = layer.fill;
    return true;
  }
  return false;
}

async function renderDecorativeLayers(
  ctx: CanvasRenderingContext2D,
  layers: EditorLayer[]
) {
  for (const layer of layers) {
    if (layer.visible === false || layer.type === "slot") continue;

    ctx.save();
    ctx.globalAlpha = (ctx.globalAlpha ?? 1) * (layer.opacity ?? 1);
    ctx.globalCompositeOperation =
      (layer.blendMode as GlobalCompositeOperation) || "source-over";

    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    ctx.translate(-layer.width / 2, -layer.height / 2);

    if (layer.shadowEnabled) {
      ctx.shadowColor = layer.shadowColor || "rgba(0,0,0,0.35)";
      ctx.shadowBlur = Number(layer.shadowBlur) || 12;
      ctx.shadowOffsetX = Number(layer.shadowOffsetX) || 0;
      ctx.shadowOffsetY = Number(layer.shadowOffsetY) || 6;
    }

    if (layer.type === "group" && Array.isArray(layer.children)) {
      await renderDecorativeLayers(ctx, layer.children);
    } else if (layer.type === "rect") {
      drawRoundedRectPath(
        ctx,
        0,
        0,
        layer.width,
        layer.height,
        layer.radius || 0
      );
      if (applyFillStyle(ctx, layer)) ctx.fill();
      if (layer.stroke && (layer.strokeWidth || 0) > 0) {
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = layer.strokeWidth || 0;
        ctx.stroke();
      }
    } else if (layer.type === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(
        layer.width / 2,
        layer.height / 2,
        Math.max(1, layer.width / 2),
        Math.max(1, layer.height / 2),
        0,
        0,
        Math.PI * 2
      );
      if (applyFillStyle(ctx, layer)) ctx.fill();
      if (layer.stroke && (layer.strokeWidth || 0) > 0) {
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = layer.strokeWidth || 0;
        ctx.stroke();
      }
    } else if (layer.type === "star") {
      const outerR = Math.min(layer.width, layer.height) / 2;
      const innerR = outerR * (layer.innerRadiusRatio || 0.45);
      drawStarPath(
        ctx,
        layer.width / 2,
        layer.height / 2,
        layer.numPoints || 5,
        outerR,
        innerR
      );
      if (applyFillStyle(ctx, layer)) ctx.fill();
      if (layer.stroke && (layer.strokeWidth || 0) > 0) {
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = layer.strokeWidth || 0;
        ctx.stroke();
      }
    } else if (layer.type === "polygon") {
      const r = Math.min(layer.width, layer.height) / 2;
      drawPolygonPath(
        ctx,
        layer.width / 2,
        layer.height / 2,
        layer.sides || 6,
        r
      );
      if (applyFillStyle(ctx, layer)) ctx.fill();
      if (layer.stroke && (layer.strokeWidth || 0) > 0) {
        ctx.strokeStyle = layer.stroke;
        ctx.lineWidth = layer.strokeWidth || 0;
        ctx.stroke();
      }
    } else if (layer.type === "line") {
      ctx.fillStyle = layer.stroke || "#111827";
      ctx.fillRect(
        0,
        0,
        layer.width,
        Math.max(1, layer.strokeWidth || layer.height || 4)
      );
    } else if (layer.type === "arrow") {
      const sw = Math.max(2, Number(layer.strokeWidth) || 6);
      const pLen = Number(layer.pointerLength) || 18;
      const pWid = Number(layer.pointerWidth) || 18;
      const midY = layer.height / 2;
      ctx.strokeStyle = layer.stroke || "#111827";
      ctx.fillStyle = layer.stroke || "#111827";
      ctx.lineWidth = sw;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(Math.max(0, layer.width - pLen), midY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(layer.width, midY);
      ctx.lineTo(Math.max(0, layer.width - pLen), midY - pWid / 2);
      ctx.lineTo(Math.max(0, layer.width - pLen), midY + pWid / 2);
      ctx.closePath();
      ctx.fill();
    } else if (layer.type === "text") {
      const fontSize = layer.fontSize || 44;
      const fontWeight = layer.fontWeight || "700";
      const fontFamily = layer.fontFamily || "Inter, sans-serif";
      ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      ctx.fillStyle = layer.color || "#111827";
      ctx.textBaseline = "top";
      const align = layer.align || "center";
      ctx.textAlign = align;
      if ("letterSpacing" in ctx && layer.letterSpacing) {
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${layer.letterSpacing}px`;
      }
      const tx =
        align === "center"
          ? layer.width / 2
          : align === "right"
            ? layer.width
            : 0;
      const lines = String(layer.text || "").split("\n");
      const lineHeight = fontSize * (Number(layer.lineHeight) || 1.2);
      lines.forEach((lineText, idx) => {
        if (layer.stroke && (layer.strokeWidth || 0) > 0) {
          ctx.strokeStyle = layer.stroke;
          ctx.lineWidth = layer.strokeWidth || 0;
          ctx.strokeText(lineText, tx, idx * lineHeight, layer.width);
        }
        ctx.fillText(lineText, tx, idx * lineHeight, layer.width);
      });
    } else if (layer.type === "image" && layer.src) {
      try {
        const img = await loadImageElement(layer.src);
        drawRoundedRectPath(
          ctx,
          0,
          0,
          layer.width,
          layer.height,
          layer.radius || 0
        );
        ctx.clip();

        const imgRatio = img.naturalWidth / img.naturalHeight;
        const boxRatio = layer.width / layer.height;
        let dw = layer.width;
        let dh = layer.height;
        if (
          (layer.fit === "cover" && imgRatio > boxRatio) ||
          (layer.fit !== "cover" && imgRatio < boxRatio)
        ) {
          dw = layer.height * imgRatio;
        } else {
          dh = layer.width / imgRatio;
        }
        const dx = (layer.width - dw) / 2;
        const dy = (layer.height - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
      } catch {
        // Ignore broken image layer
      }
    }

    ctx.restore();
  }
}

function punchSlotCutouts(ctx: CanvasRenderingContext2D, layers: EditorLayer[]) {
  for (const layer of layers) {
    if (layer.visible === false) continue;
    if (layer.type === "group" && Array.isArray(layer.children)) {
      ctx.save();
      ctx.translate(layer.x, layer.y);
      punchSlotCutouts(ctx, layer.children);
      ctx.restore();
      continue;
    }
    if (layer.type !== "slot") continue;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    ctx.translate(-layer.width / 2, -layer.height / 2);
    drawRoundedRectPath(
      ctx,
      0,
      0,
      layer.width,
      layer.height,
      layer.radius || 0
    );
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.restore();
  }
}

export async function bakeDecorativeLayersToWebp(
  template: EditorTemplate,
  layers: EditorLayer[]
): Promise<string> {
  const width = template.width || 602;
  const height = template.height || 1795;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return template.frameImage || "";

  if (template.backgroundColor) {
    ctx.fillStyle = template.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  if (template.frameImage) {
    try {
      const frameImg = await loadImageElement(template.frameImage);
      ctx.drawImage(frameImg, 0, 0, width, height);
    } catch {
      // Ignore broken frame image
    }
  }

  await renderDecorativeLayers(ctx, layers);
  punchSlotCutouts(ctx, layers);

  const pngBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!pngBlob) return canvas.toDataURL("image/png");
  const compressed = await compressToTransparentWebp(pngBlob, 2);
  return readFileAsDataUrl(compressed);
}
