"use client";

import React, { useEffect } from "react";
import type { EditorLayer } from "@/lib/editor/editorStore";

export interface EditorContextMenuState {
  x: number;
  y: number;
  layerId?: string;
}

export function EditorContextMenu({
  menu,
  selectedCount,
  targetLayer,
  hasClipboard,
  onClose,
  onCopy,
  onPaste,
  onDuplicate,
  onBringToFront,
  onBringForward,
  onSendBackward,
  onSendToBack,
  onGroup,
  onUngroup,
  onFlipH,
  onFlipV,
  onToggleLock,
  onToggleVisible,
  onDelete,
}: {
  menu: EditorContextMenuState | null;
  selectedCount: number;
  targetLayer: EditorLayer | null;
  hasClipboard: boolean;
  onClose: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onSendToBack: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onToggleLock: (layer: EditorLayer) => void;
  onToggleVisible: (layer: EditorLayer) => void;
  onDelete: () => void;
}) {
  useEffect(() => {
    if (!menu) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleClick = () => onClose();
    window.addEventListener("keydown", handleKey);
    window.addEventListener("pointerdown", handleClick);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("pointerdown", handleClick);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.min(menu.x, vw - 220);
  const top = Math.min(menu.y, vh - 360);

  return (
    <div
      className="context-menu"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => onClose()}
    >
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onCopy}
      >
        <span>Copy</span>
        <kbd>⌘C</kbd>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={!hasClipboard}
        onClick={onPaste}
      >
        <span>Paste</span>
        <kbd>⌘V</kbd>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onDuplicate}
      >
        <span>Duplicate</span>
        <kbd>⌘D</kbd>
      </button>

      <div className="context-menu-divider" />

      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onBringToFront}
      >
        <span>Bring to Front</span>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onBringForward}
      >
        <span>Bring Forward</span>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onSendBackward}
      >
        <span>Send Backward</span>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onSendToBack}
      >
        <span>Send to Back</span>
      </button>

      <div className="context-menu-divider" />

      {selectedCount >= 2 && (
        <button type="button" className="context-menu-item" onClick={onGroup}>
          <span>Group Selection</span>
          <kbd>⌘G</kbd>
        </button>
      )}
      {selectedCount === 1 && targetLayer?.type === "group" && (
        <button type="button" className="context-menu-item" onClick={onUngroup}>
          <span>Ungroup</span>
          <kbd>⇧⌘G</kbd>
        </button>
      )}

      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onFlipH}
      >
        <span>Flip Horizontal</span>
      </button>
      <button
        type="button"
        className="context-menu-item"
        disabled={selectedCount === 0}
        onClick={onFlipV}
      >
        <span>Flip Vertical</span>
      </button>

      {targetLayer && (
        <>
          <div className="context-menu-divider" />
          <button
            type="button"
            className="context-menu-item"
            onClick={() => onToggleLock(targetLayer)}
          >
            <span>{targetLayer.locked ? "Unlock" : "Lock"}</span>
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => onToggleVisible(targetLayer)}
          >
            <span>{targetLayer.visible === false ? "Show" : "Hide"}</span>
          </button>
        </>
      )}

      <div className="context-menu-divider" />
      <button
        type="button"
        className="context-menu-item danger"
        disabled={selectedCount === 0}
        onClick={onDelete}
      >
        <span>Delete</span>
        <kbd>⌫</kbd>
      </button>
    </div>
  );
}
