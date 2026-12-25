"use client";

import React from "react";
import {
  ArrowRight,
  Camera,
  Circle,
  Hand,
  Hexagon,
  ImagePlus,
  Minus,
  MousePointer2,
  Square,
  Star,
  Type,
} from "lucide-react";

export type EditorToolId =
  | "select"
  | "slot"
  | "rect"
  | "ellipse"
  | "star"
  | "polygon"
  | "line"
  | "arrow"
  | "text"
  | "image"
  | "hand";

const TOOLS: Array<{
  id: EditorToolId;
  label: string;
  shortcut: string;
  Icon: React.ComponentType<{ size?: number }>;
}> = [
  { id: "select", label: "Pilih", shortcut: "V", Icon: MousePointer2 },
  { id: "slot", label: "Slot Foto", shortcut: "S", Icon: Camera },
  { id: "rect", label: "Persegi", shortcut: "R", Icon: Square },
  { id: "ellipse", label: "Elips", shortcut: "O", Icon: Circle },
  { id: "star", label: "Bintang", shortcut: "K", Icon: Star },
  { id: "polygon", label: "Poligon", shortcut: "P", Icon: Hexagon },
  { id: "line", label: "Garis", shortcut: "L", Icon: Minus },
  { id: "arrow", label: "Panah", shortcut: "A", Icon: ArrowRight },
  { id: "text", label: "Teks", shortcut: "T", Icon: Type },
  { id: "image", label: "Gambar / Stiker", shortcut: "I", Icon: ImagePlus },
  { id: "hand", label: "Geser Kanvas", shortcut: "H", Icon: Hand },
];

export function EditorToolDock({
  activeTool,
  onSelectTool,
  onPickImage,
}: {
  activeTool: EditorToolId;
  onSelectTool: (tool: EditorToolId) => void;
  onPickImage: () => void;
}) {
  return (
    <div className="tool-dock" role="toolbar" aria-label="Editor Tools">
      {TOOLS.map(({ id, label, shortcut, Icon }) => (
        <button
          key={id}
          type="button"
          className={`ed-btn ${activeTool === id ? "ed-btn-primary" : "ed-btn-ghost"}`}
          onClick={() => {
            if (id === "image") {
              onPickImage();
            } else {
              onSelectTool(id);
            }
          }}
          title={`${label} (${shortcut})`}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}
