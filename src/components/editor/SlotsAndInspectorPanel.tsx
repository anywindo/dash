"use client";

import React, { useEffect, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartVertical,
  ChevronDown,
  FlipHorizontal2,
  FlipVertical2,
  FolderPlus,
  RotateCcw,
  RotateCw,
  Ungroup,
  Upload,
} from "lucide-react";
import { LAYOUT_PRESETS } from "@/lib/editor/editorUtils";
import {
  BLEND_MODES,
  FONT_FAMILIES,
  ensureGoogleFontLoaded,
} from "@/lib/editor/layerModel";
import type { EditorLayer, EditorTemplate } from "@/lib/editor/editorStore";

function InspectorSection({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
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

export function SlotsAndInspectorPanel({
  template,
  layers,
  selectedLayer,
  selectedLayers = [],
  onDuplicateLayer,
  onMoveLayer,
  onUpdateLayer,
  onDeleteLayer,
  onReplaceImageLayer,
  onGroupSelected,
  onUngroupSelected,
  onFlipSelected,
  onAlignSelected,
  onApplyLayout,
  onDistributeSlots,
  onMatchSlotSizes,
  onApplyCornerRadiusAll,
}: {
  template: EditorTemplate;
  layers: EditorLayer[];
  selectedLayer: EditorLayer | null;
  selectedLayers?: EditorLayer[];
  onDuplicateLayer: () => void;
  onMoveLayer: (direction: number) => void;
  onUpdateLayer: (
    layerId: string,
    updates: Partial<EditorLayer>,
    commit?: boolean
  ) => void;
  onDeleteLayer: (layerIds: string | string[]) => void;
  onReplaceImageLayer: (layerId: string) => void;
  onGroupSelected: () => void;
  onUngroupSelected: (targetId?: string) => void;
  onFlipSelected: (axis: "x" | "y") => void;
  onAlignSelected: (
    mode: "left" | "centerH" | "right" | "top" | "centerV" | "bottom"
  ) => void;
  onApplyLayout: (
    cols: number,
    rows: number,
    margin: number,
    gap: number,
    radius?: number
  ) => void;
  onDistributeSlots: (axis: "h" | "v") => void;
  onMatchSlotSizes: () => void;
  onApplyCornerRadiusAll: (radius: number) => void;
}) {
  const [layoutMargin, setLayoutMargin] = useState(48);
  const [layoutGap, setLayoutGap] = useState(24);

  const slotLayers = layers.filter((l) => l.type === "slot");
  const firstNonZeroRadius = slotLayers.find((s) => (s.radius || 0) > 0)?.radius;
  const [roundedEnabled, setRoundedEnabled] = useState(() =>
    Boolean(firstNonZeroRadius)
  );
  const [cornerRadius, setCornerRadius] = useState(
    () => firstNonZeroRadius || 16
  );

  useEffect(() => {
    const activeRadius = template.slots?.find((s) => (s.radius || 0) > 0)?.radius;
    setRoundedEnabled(Boolean(activeRadius));
    if (activeRadius) setCornerRadius(activeRadius);
  }, [template.id, template.slots]);

  const isMulti = selectedLayers.length >= 2;
  const hasFill =
    selectedLayer &&
    ["rect", "ellipse", "star", "polygon"].includes(selectedLayer.type);
  const hasShadow =
    selectedLayer &&
    [
      "rect",
      "ellipse",
      "star",
      "polygon",
      "text",
      "image",
      "line",
      "arrow",
    ].includes(selectedLayer.type);

  return (
    <aside className="panel right">
      <InspectorSection title="Layout Slot" note="Grid & perataan">
        <div className="layout-preset-grid">
          {LAYOUT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="ed-btn ed-btn-secondary"
              onClick={() =>
                onApplyLayout(
                  preset.cols,
                  preset.rows,
                  layoutMargin,
                  layoutGap,
                  roundedEnabled ? cornerRadius : 0
                )
              }
              title={`Terapkan layout grid ${preset.label}`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="form-grid">
          <label>
            Margin (px)
            <input
              type="number"
              min="0"
              step="4"
              value={layoutMargin}
              onChange={(e) => setLayoutMargin(Number(e.target.value))}
            />
          </label>
          <label>
            Jarak (px)
            <input
              type="number"
              min="0"
              step="4"
              value={layoutGap}
              onChange={(e) => setLayoutGap(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="layout-arrange-row">
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            disabled={slotLayers.length < 3}
            onClick={() => onDistributeSlots("v")}
            title="Ratakan jarak vertikal"
          >
            Space V
          </button>
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            disabled={slotLayers.length < 3}
            onClick={() => onDistributeSlots("h")}
            title="Ratakan jarak horizontal"
          >
            Space H
          </button>
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            disabled={slotLayers.length < 2}
            onClick={onMatchSlotSizes}
            title="Samakan ukuran semua slot"
          >
            Same Size
          </button>
        </div>

        <label className="ed-checkbox-row">
          <input
            type="checkbox"
            checked={roundedEnabled}
            onChange={(e) => {
              const checked = e.target.checked;
              setRoundedEnabled(checked);
              onApplyCornerRadiusAll(checked ? cornerRadius || 16 : 0);
            }}
          />
          <span>Sudut Membulat (Rounded)</span>
        </label>

        {roundedEnabled && (
          <label>
            Corner Radius (px)
            <input
              type="number"
              min="0"
              max="160"
              step="2"
              value={cornerRadius}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCornerRadius(val);
                onApplyCornerRadiusAll(val);
              }}
            />
          </label>
        )}
      </InspectorSection>

      <InspectorSection
        title="Inspector"
        note={
          isMulti
            ? `${selectedLayers.length} dipilih`
            : selectedLayer
              ? selectedLayer.name
              : "Belum ada layer dipilih"
        }
      >
        {isMulti ? (
          <>
            <div className="inspector-summary">
              <strong>{selectedLayers.length} Layer Dipilih</strong>
              <span>Sejajarkan, grupkan, atau ubah bersama</span>
            </div>

            <div>
              <span className="ed-mini-label">Sejajarkan</span>
              <div
                className="align-toolbar"
                style={{ gridTemplateColumns: "repeat(6, 1fr)" }}
              >
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Left"
                  onClick={() => onAlignSelected("left")}
                >
                  <AlignLeft size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Center H"
                  onClick={() => onAlignSelected("centerH")}
                >
                  <AlignCenterHorizontal size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Right"
                  onClick={() => onAlignSelected("right")}
                >
                  <AlignRight size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Top"
                  onClick={() => onAlignSelected("top")}
                >
                  <AlignStartVertical size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Center V"
                  onClick={() => onAlignSelected("centerV")}
                >
                  <AlignCenterVertical size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Align Bottom"
                  onClick={() => onAlignSelected("bottom")}
                >
                  <AlignEndVertical size={14} />
                </button>
              </div>
            </div>

            <div className="button-grid">
              <button
                type="button"
                className="ed-btn ed-btn-primary"
                onClick={onGroupSelected}
              >
                <FolderPlus size={14} /> Group (⌘G)
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={onDuplicateLayer}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={() => onFlipSelected("x")}
              >
                <FlipHorizontal2 size={14} /> Flip H
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={() => onFlipSelected("y")}
              >
                <FlipVertical2 size={14} /> Flip V
              </button>
            </div>
            <button
              type="button"
              className="ed-btn ed-btn-danger"
              onClick={() => onDeleteLayer(selectedLayers.map((l) => l.id))}
            >
              Hapus Pilihan ({selectedLayers.length})
            </button>
          </>
        ) : !selectedLayer ? (
          <div className="empty-state">
            Pilih layer di kanvas atau panel Layers untuk mengubah propertinya.
          </div>
        ) : (
          <>
            <div className="inspector-summary">
              <strong>{selectedLayer.name}</strong>
              <span>
                {selectedLayer.type.toUpperCase()} ·{" "}
                {Math.round(selectedLayer.width)} ×{" "}
                {Math.round(selectedLayer.height)} px
              </span>
            </div>

            <label>
              Nama
              <input
                value={selectedLayer.name}
                onChange={(event) =>
                  onUpdateLayer(selectedLayer.id, { name: event.target.value })
                }
              />
            </label>

            <div className="form-grid">
              {(["x", "y", "width", "height", "rotation"] as const).map(
                (field) => (
                  <label key={field}>
                    {field === "rotation"
                      ? "Rotasi (°)"
                      : field[0].toUpperCase() + field.slice(1)}
                    <input
                      type="number"
                      value={Math.round(Number(selectedLayer[field]) || 0)}
                      onChange={(event) =>
                        onUpdateLayer(selectedLayer.id, {
                          [field]: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                )
              )}
              <label>
                Opasitas (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="5"
                  value={Math.round((selectedLayer.opacity ?? 1) * 100)}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, {
                      opacity: Math.min(
                        1,
                        Math.max(0, Number(e.target.value) / 100)
                      ),
                    })
                  }
                />
              </label>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <span className="ed-mini-label" style={{ marginBottom: 0 }}>
                  Putar
                </span>
                <div
                  className="button-grid"
                  style={{ gridTemplateColumns: "repeat(3, auto)" }}
                >
                  <button
                    type="button"
                    className="ed-btn ed-btn-secondary"
                    onClick={() => {
                      const raw = Math.round(selectedLayer.rotation || 0) - 90;
                      const next = ((((raw + 180) % 360) + 360) % 360) - 180;
                      onUpdateLayer(selectedLayer.id, { rotation: next });
                    }}
                    title="Putar 90° kiri"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    className="ed-btn ed-btn-secondary"
                    onClick={() => {
                      const raw = Math.round(selectedLayer.rotation || 0) + 90;
                      const next = ((((raw + 180) % 360) + 360) % 360) - 180;
                      onUpdateLayer(selectedLayer.id, { rotation: next });
                    }}
                    title="Putar 90° kanan"
                  >
                    <RotateCw size={14} />
                  </button>
                  <button
                    type="button"
                    className="ed-btn ed-btn-secondary"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { rotation: 0 })
                    }
                    disabled={Math.round(selectedLayer.rotation || 0) === 0}
                    title="Reset rotasi 0°"
                  >
                    0°
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="-180"
                max="180"
                step="1"
                value={Math.max(
                  -180,
                  Math.min(180, Math.round(selectedLayer.rotation || 0))
                )}
                onChange={(event) =>
                  onUpdateLayer(selectedLayer.id, {
                    rotation: Number(event.target.value),
                  })
                }
              />
            </div>

            <div className="form-grid">
              <label>
                Blend Mode
                <select
                  value={selectedLayer.blendMode || "source-over"}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, {
                      blendMode: e.target.value,
                    })
                  }
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <span className="ed-mini-label" style={{ marginBottom: 0 }}>
                  Flip
                </span>
                <div className="button-grid">
                  <button
                    type="button"
                    className={`ed-btn ${selectedLayer.flipX ? "ed-btn-primary" : "ed-btn-secondary"}`}
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, {
                        flipX: !selectedLayer.flipX,
                      })
                    }
                    title="Flip Horizontal"
                  >
                    <FlipHorizontal2 size={14} />
                  </button>
                  <button
                    type="button"
                    className={`ed-btn ${selectedLayer.flipY ? "ed-btn-primary" : "ed-btn-secondary"}`}
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, {
                        flipY: !selectedLayer.flipY,
                      })
                    }
                    title="Flip Vertical"
                  >
                    <FlipVertical2 size={14} />
                  </button>
                </div>
              </div>
            </div>

            {selectedLayer.type === "group" && (
              <button
                type="button"
                className="ed-btn ed-btn-primary"
                onClick={() => onUngroupSelected(selectedLayer.id)}
              >
                <Ungroup size={14} /> Ungroup (
                {selectedLayer.children?.length || 0} item)
              </button>
            )}

            {selectedLayer.type === "slot" && (
              <div className="form-grid">
                <label>
                  Radius
                  <input
                    type="number"
                    min="0"
                    max="160"
                    value={Math.round(selectedLayer.radius || 0)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        radius: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label>
                  Fit
                  <select
                    value={selectedLayer.fit || "cover"}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { fit: e.target.value })
                    }
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                  </select>
                </label>
              </div>
            )}

            {hasFill && (
              <>
                <div className="form-grid">
                  <label>
                    Fill Type
                    <select
                      value={selectedLayer.fillType || "solid"}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          fillType: e.target.value as "solid" | "gradient",
                        })
                      }
                    >
                      <option value="solid">Solid</option>
                      <option value="gradient">Linear Gradient</option>
                    </select>
                  </label>
                  {selectedLayer.fillType === "gradient" && (
                    <label>
                      Angle (°)
                      <input
                        type="number"
                        step="15"
                        value={Number(selectedLayer.gradientAngle ?? 45)}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            gradientAngle: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                </div>

                {selectedLayer.fillType === "gradient" ? (
                  <div className="form-grid">
                    <label>
                      Color 1
                      <div className="color-field-row">
                        <input
                          type="color"
                          value={selectedLayer.gradientColor1 || "#6366f1"}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              gradientColor1: e.target.value,
                            })
                          }
                        />
                        <input
                          type="text"
                          value={selectedLayer.gradientColor1 || "#6366f1"}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              gradientColor1: e.target.value,
                            })
                          }
                        />
                      </div>
                    </label>
                    <label>
                      Color 2
                      <div className="color-field-row">
                        <input
                          type="color"
                          value={selectedLayer.gradientColor2 || "#ec4899"}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              gradientColor2: e.target.value,
                            })
                          }
                        />
                        <input
                          type="text"
                          value={selectedLayer.gradientColor2 || "#ec4899"}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              gradientColor2: e.target.value,
                            })
                          }
                        />
                      </div>
                    </label>
                  </div>
                ) : (
                  <label>
                    Fill
                    <div className="color-field-row">
                      <input
                        type="color"
                        value={selectedLayer.fill || "#6366f1"}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            fill: e.target.value,
                          })
                        }
                      />
                      <input
                        type="text"
                        value={selectedLayer.fill || ""}
                        placeholder="transparent"
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            fill: e.target.value,
                          })
                        }
                      />
                    </div>
                  </label>
                )}

                <div className="form-grid">
                  <label>
                    Stroke
                    <div className="color-field-row">
                      <input
                        type="color"
                        value={selectedLayer.stroke || "#111827"}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            stroke: e.target.value,
                            strokeWidth: selectedLayer.strokeWidth || 2,
                          })
                        }
                      />
                      <input
                        type="text"
                        value={selectedLayer.stroke || ""}
                        placeholder="none"
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            stroke: e.target.value,
                          })
                        }
                      />
                    </div>
                  </label>
                  <label>
                    Stroke Width
                    <input
                      type="number"
                      min="0"
                      max="40"
                      value={Number(selectedLayer.strokeWidth) || 0}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          strokeWidth: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>

                {selectedLayer.type === "rect" && (
                  <label>
                    Corner Radius
                    <input
                      type="number"
                      min="0"
                      max="160"
                      value={Math.round(selectedLayer.radius || 0)}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          radius: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                )}

                {selectedLayer.type === "star" && (
                  <div className="form-grid">
                    <label>
                      Points
                      <input
                        type="number"
                        min="3"
                        max="24"
                        value={Number(selectedLayer.numPoints) || 5}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            numPoints: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Inner Ratio
                      <input
                        type="number"
                        min="0.1"
                        max="0.9"
                        step="0.05"
                        value={Number(selectedLayer.innerRadiusRatio) || 0.45}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            innerRadiusRatio: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                )}

                {selectedLayer.type === "polygon" && (
                  <label>
                    Sides
                    <input
                      type="number"
                      min="3"
                      max="24"
                      value={Number(selectedLayer.sides) || 6}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          sides: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                )}
              </>
            )}

            {(selectedLayer.type === "line" ||
              selectedLayer.type === "arrow") && (
              <div className="form-grid">
                <label>
                  Stroke
                  <div className="color-field-row">
                    <input
                      type="color"
                      value={selectedLayer.stroke || "#111827"}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          stroke: e.target.value,
                        })
                      }
                    />
                    <input
                      type="text"
                      value={selectedLayer.stroke || "#111827"}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          stroke: e.target.value,
                        })
                      }
                    />
                  </div>
                </label>
                <label>
                  Thickness
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={Number(selectedLayer.strokeWidth) || 6}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value));
                      onUpdateLayer(
                        selectedLayer.id,
                        selectedLayer.type === "line"
                          ? { strokeWidth: val, height: val }
                          : { strokeWidth: val }
                      );
                    }}
                  />
                </label>
              </div>
            )}

            {selectedLayer.type === "text" && (
              <>
                <label>
                  Text
                  <textarea
                    rows={2}
                    value={selectedLayer.text || ""}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { text: e.target.value })
                    }
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Font
                    <select
                      value={selectedLayer.fontFamily || "Inter"}
                      onChange={(e) => {
                        ensureGoogleFontLoaded(e.target.value);
                        onUpdateLayer(selectedLayer.id, {
                          fontFamily: e.target.value,
                        });
                      }}
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Size
                    <input
                      type="number"
                      min="8"
                      max="300"
                      value={Number(selectedLayer.fontSize) || 44}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          fontSize: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    Weight
                    <select
                      value={String(selectedLayer.fontWeight || "700")}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          fontWeight: e.target.value,
                        })
                      }
                    >
                      <option value="400">Regular</option>
                      <option value="600">Semibold</option>
                      <option value="700">Bold</option>
                      <option value="800">ExtraBold</option>
                    </select>
                  </label>
                  <label>
                    Align
                    <select
                      value={selectedLayer.align || "center"}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          align: e.target.value as "left" | "center" | "right",
                        })
                      }
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label>
                    Letter Spacing
                    <input
                      type="number"
                      step="1"
                      value={Number(selectedLayer.letterSpacing) || 0}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          letterSpacing: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    Line Height
                    <input
                      type="number"
                      min="0.6"
                      max="3"
                      step="0.1"
                      value={Number(selectedLayer.lineHeight) || 1.2}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          lineHeight: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>
                <div className="form-grid">
                  <label>
                    Color
                    <div className="color-field-row">
                      <input
                        type="color"
                        value={selectedLayer.color || "#111827"}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            color: e.target.value,
                          })
                        }
                      />
                      <input
                        type="text"
                        value={selectedLayer.color || "#111827"}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            color: e.target.value,
                          })
                        }
                      />
                    </div>
                  </label>
                  <label>
                    Outline
                    <div className="color-field-row">
                      <input
                        type="color"
                        value={selectedLayer.stroke || "#ffffff"}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            stroke: e.target.value,
                            strokeWidth: selectedLayer.strokeWidth || 2,
                          })
                        }
                      />
                      <input
                        type="number"
                        min="0"
                        max="20"
                        value={Number(selectedLayer.strokeWidth) || 0}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            strokeWidth: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  </label>
                </div>
              </>
            )}

            {selectedLayer.type === "image" && (
              <>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  onClick={() => onReplaceImageLayer(selectedLayer.id)}
                >
                  <Upload size={14} />
                  <span>Ganti Gambar</span>
                </button>
                <div className="form-grid">
                  <label>
                    Fit
                    <select
                      value={selectedLayer.fit || "contain"}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, { fit: e.target.value })
                      }
                    >
                      <option value="contain">Contain</option>
                      <option value="cover">Cover</option>
                    </select>
                  </label>
                  <label>
                    Radius
                    <input
                      type="number"
                      min="0"
                      max="160"
                      value={Math.round(selectedLayer.radius || 0)}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, {
                          radius: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </div>
              </>
            )}

            {hasShadow && (
              <div className="shadow-box">
                <label className="ed-checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedLayer.shadowEnabled)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, {
                        shadowEnabled: e.target.checked,
                      })
                    }
                  />
                  <span>Drop Shadow</span>
                </label>
                {selectedLayer.shadowEnabled && (
                  <div className="form-grid" style={{ marginTop: "8px" }}>
                    <label>
                      Blur
                      <input
                        type="number"
                        min="0"
                        max="80"
                        value={Number(selectedLayer.shadowBlur) ?? 12}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            shadowBlur: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Color
                      <input
                        type="color"
                        value={
                          selectedLayer.shadowColor?.startsWith("#")
                            ? selectedLayer.shadowColor
                            : "#000000"
                        }
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            shadowColor: e.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Offset X
                      <input
                        type="number"
                        value={Number(selectedLayer.shadowOffsetX) || 0}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            shadowOffsetX: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Offset Y
                      <input
                        type="number"
                        value={Number(selectedLayer.shadowOffsetY) ?? 6}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            shadowOffsetY: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            <div>
              <span className="ed-mini-label">Sejajarkan ke Kanvas</span>
              <div className="align-toolbar">
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Rata Kiri"
                  onClick={() => onUpdateLayer(selectedLayer.id, { x: 0 })}
                >
                  <AlignLeft size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Tengah Horizontal"
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, {
                      x: Math.round((template.width - selectedLayer.width) / 2),
                    })
                  }
                >
                  <AlignCenterHorizontal size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Tengah Vertikal"
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, {
                      y: Math.round(
                        (template.height - selectedLayer.height) / 2
                      ),
                    })
                  }
                >
                  <AlignCenterVertical size={14} />
                </button>
                <button
                  type="button"
                  className="ed-btn ed-btn-secondary"
                  title="Rata Kanan"
                  onClick={() =>
                    onUpdateLayer(selectedLayer.id, {
                      x: template.width - selectedLayer.width,
                    })
                  }
                >
                  <AlignRight size={14} />
                </button>
              </div>
            </div>

            <div className="button-grid">
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={onDuplicateLayer}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={() => onMoveLayer(1)}
              >
                Bring Forward
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-secondary"
                onClick={() => onMoveLayer(-1)}
              >
                Send Backward
              </button>
              <button
                type="button"
                className="ed-btn ed-btn-danger"
                onClick={() => onDeleteLayer(selectedLayer.id)}
              >
                Hapus
              </button>
            </div>
          </>
        )}
      </InspectorSection>
    </aside>
  );
}
