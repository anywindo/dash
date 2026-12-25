"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Sparkles, Trash2, Upload } from "lucide-react";
import { LayersPanel } from "./LayersPanel";
import {
  CANVAS_PRESETS,
  TEMPLATE_COLOR_STYLES,
  TEMPLATE_THEMES,
  formatMm,
  type CanvasPreset,
} from "@/lib/templates";
import type { EditorLayer, EditorTemplate } from "@/lib/editor/editorStore";
import type { EditorContextMenuState } from "./EditorContextMenu";
import type { KioskDevice, TemplateSyncMode } from "@/types/database";

function EditorCollapsible({
  title,
  note,
  defaultOpen = true,
  children,
}: {
  title: string;
  note?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="ed-section">
      <button
        type="button"
        className="ed-section-head"
        onClick={() => setOpen((o) => !o)}
      >
        <div>
          <strong>{title}</strong>
          {note ? <span>{note}</span> : null}
        </div>
        <ChevronDown
          size={15}
          style={{
            transform: open ? "rotate(0deg)" : "rotate(-90deg)",
            transition: "transform 150ms ease",
          }}
        />
      </button>
      {open && <div className="ed-section-body">{children}</div>}
    </section>
  );
}

export function TemplateSettingsPanel({
  scope,
  devices = [],
  template,
  layers,
  selectedLayerIds,
  selectedPreset,
  frameInputRef,
  onSelectLayer,
  onAddSlot,
  onReorderLayers,
  onUpdateLayer,
  onDeleteLayer,
  onUpdateTemplate,
  onChangePreset,
  onUploadFrameFile,
  onMatchSlots,
  onContextMenu,
}: {
  scope: "local" | "cloud";
  devices?: Pick<KioskDevice, "id" | "device_name" | "device_id">[];
  template: EditorTemplate;
  layers: EditorLayer[];
  selectedLayerIds: string[];
  selectedPreset: CanvasPreset;
  frameInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectLayer: (layerId: string, additive?: boolean) => void;
  onAddSlot: () => void;
  onReorderLayers: (fromIndex: number, toIndex: number) => void;
  onUpdateLayer: (layerId: string, updates: Partial<EditorLayer>) => void;
  onDeleteLayer: (layerIds: string | string[]) => void;
  onUpdateTemplate: (next: EditorTemplate, commit?: boolean) => void;
  onChangePreset: (presetId: string) => void;
  onUploadFrameFile: (file: File) => void;
  onMatchSlots: () => void;
  onContextMenu?: (menu: EditorContextMenuState) => void;
}) {
  const [activeTab, setActiveTab] = useState<"template" | "layers">("template");
  const [tagsInput, setTagsInput] = useState(() =>
    (template.tags || []).join(", ")
  );
  const [isDraggingFrame, setIsDraggingFrame] = useState(false);
  const isEditingTagsRef = useRef(false);

  useEffect(() => {
    if (!isEditingTagsRef.current) {
      setTagsInput((template.tags || []).join(", "));
    }
  }, [template.id, template.tags]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFrame(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadFrameFile(file);
    }
  };

  const toggleTargetDevice = (deviceId: string) => {
    const current = template.targetDeviceIds || [];
    const next = current.includes(deviceId)
      ? current.filter((id) => id !== deviceId)
      : [...current, deviceId];
    onUpdateTemplate({ ...template, targetDeviceIds: next });
  };

  return (
    <aside className="panel">
      <div className="panel-tabs">
        <button
          type="button"
          className={`panel-tab ${activeTab === "template" ? "active" : ""}`}
          onClick={() => setActiveTab("template")}
        >
          Template
        </button>
        <button
          type="button"
          className={`panel-tab ${activeTab === "layers" ? "active" : ""}`}
          onClick={() => setActiveTab("layers")}
        >
          Layers
        </button>
      </div>

      {activeTab === "layers" ? (
        <LayersPanel
          layers={layers}
          selectedLayerIds={selectedLayerIds}
          onSelectLayer={onSelectLayer}
          onAddSlot={onAddSlot}
          onReorderLayers={onReorderLayers}
          onUpdateLayer={onUpdateLayer}
          onDeleteLayer={onDeleteLayer}
          onContextMenu={onContextMenu}
        />
      ) : (
        <>
          <EditorCollapsible title="Info Template" note="Metadata & kategori">
            <label>
              Nama Template
              <input
                value={template.name || ""}
                onChange={(event) =>
                  onUpdateTemplate({ ...template, name: event.target.value })
                }
              />
            </label>

            <label>
              Deskripsi
              <textarea
                value={template.description || ""}
                onChange={(event) =>
                  onUpdateTemplate({
                    ...template,
                    description: event.target.value,
                  })
                }
                rows={2}
              />
            </label>

            <label>
              Tags (pisahkan koma)
              <input
                value={tagsInput}
                onFocus={() => {
                  isEditingTagsRef.current = true;
                }}
                onChange={(event) => {
                  const raw = event.target.value;
                  setTagsInput(raw);
                  onUpdateTemplate({
                    ...template,
                    tags: raw
                      .split(",")
                      .map((tag) => tag.trim())
                      .filter(Boolean),
                  });
                }}
                onBlur={() => {
                  isEditingTagsRef.current = false;
                  setTagsInput((template.tags || []).join(", "));
                }}
                placeholder="vintage, minimal, wedding"
              />
            </label>

            <div className="form-grid">
              <label>
                Tema
                <select
                  value={template.theme || "General"}
                  onChange={(event) =>
                    onUpdateTemplate({ ...template, theme: event.target.value })
                  }
                >
                  {TEMPLATE_THEMES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Gaya Warna
                <select
                  value={template.colorStyle || "Light"}
                  onChange={(event) =>
                    onUpdateTemplate({
                      ...template,
                      colorStyle: event.target.value,
                    })
                  }
                >
                  {TEMPLATE_COLOR_STYLES.map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </EditorCollapsible>

          {scope === "local" && (
            <EditorCollapsible title="Sinkronisasi Kiosk" note="Target perangkat">
              <label className="ed-checkbox-row">
                <input
                  type="checkbox"
                  checked={template.isActive !== false}
                  onChange={(e) =>
                    onUpdateTemplate({
                      ...template,
                      isActive: e.target.checked,
                    })
                  }
                />
                <span>Aktif di Kiosk</span>
              </label>

              <label>
                Mode Distribusi
                <select
                  value={template.syncMode || "all"}
                  onChange={(e) =>
                    onUpdateTemplate({
                      ...template,
                      syncMode: e.target.value as TemplateSyncMode,
                    })
                  }
                >
                  <option value="all">Semua Kiosk Tenant</option>
                  <option value="selected">Kiosk Tertentu</option>
                  <option value="none">Draft (Jangan Sinkronkan)</option>
                </select>
              </label>

              {template.syncMode === "selected" && (
                <div className="ed-device-checklist">
                  {devices.length === 0 ? (
                    <span className="ed-hint">Belum ada perangkat terdaftar.</span>
                  ) : (
                    devices.map((d) => (
                      <label key={d.id} className="ed-checkbox-row">
                        <input
                          type="checkbox"
                          checked={(template.targetDeviceIds || []).includes(d.id)}
                          onChange={() => toggleTargetDevice(d.id)}
                        />
                        <span>{d.device_name}</span>
                      </label>
                    ))
                  )}
                </div>
              )}
            </EditorCollapsible>
          )}

          <EditorCollapsible title="Frame Artwork" note="PNG / WebP transparan">
            <div
              className={`frame-dropzone ${isDraggingFrame ? "dragging" : ""}`}
              onClick={() => frameInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFrame(true);
              }}
              onDragLeave={() => setIsDraggingFrame(false)}
              onDrop={handleDrop}
            >
              {template.frameImage ? (
                <div className="frame-dropzone-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={template.frameImage} alt="Uploaded frame" />
                  <div className="frame-dropzone-text">
                    <strong>Frame terunggah</strong>
                    <small>Klik atau seret gambar baru untuk ganti</small>
                  </div>
                </div>
              ) : (
                <div className="frame-dropzone-empty">
                  <Upload size={18} />
                  <div>
                    <strong>Unggah Frame</strong>
                    <small>PNG transparan (atau seret ke sini)</small>
                  </div>
                </div>
              )}
            </div>

            <div className="frame-actions-compact">
              <button
                type="button"
                className="ed-btn ed-btn-ai"
                onClick={onMatchSlots}
              >
                <Sparkles size={14} />
                <span>Auto-Match Slots</span>
              </button>
              {template.frameImage && (
                <button
                  type="button"
                  className="ed-btn ed-btn-ghost"
                  onClick={() =>
                    onUpdateTemplate({ ...template, frameImage: "" })
                  }
                  title="Hapus Frame"
                >
                  <Trash2 size={14} />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          </EditorCollapsible>

          <EditorCollapsible title="Ukuran Kanvas" note="Preset & warna dasar">
            <label>
              Preset
              <select
                value={selectedPreset.id}
                onChange={(event) => onChangePreset(event.target.value)}
              >
                {CANVAS_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Warna Latar
              <div className="color-field-row">
                <input
                  type="color"
                  value={template.backgroundColor || "#ffffff"}
                  onChange={(e) =>
                    onUpdateTemplate({
                      ...template,
                      backgroundColor: e.target.value,
                    })
                  }
                />
                <input
                  type="text"
                  value={template.backgroundColor || "#ffffff"}
                  onChange={(e) =>
                    onUpdateTemplate({
                      ...template,
                      backgroundColor: e.target.value,
                    })
                  }
                />
              </div>
            </label>

            <div className="output-card">
              <div>
                <span>Piksel</span>
                <strong>
                  {template.width} × {template.height} px
                </strong>
              </div>
              <div>
                <span>Cetak</span>
                <strong>
                  {formatMm(selectedPreset.mmWidth)} ×{" "}
                  {formatMm(selectedPreset.mmHeight)} mm
                </strong>
              </div>
            </div>
          </EditorCollapsible>
        </>
      )}

      <input
        ref={frameInputRef}
        className="hidden-file"
        type="file"
        accept="image/png,image/webp,image/jpeg"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadFrameFile(file);
          e.target.value = "";
        }}
      />
    </aside>
  );
}
