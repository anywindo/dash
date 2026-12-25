"use client";

import React, { useState } from "react";
import { ArrowLeft, Cloud, HardDrive, Redo2, RefreshCw, Save, Undo2 } from "lucide-react";

export function EditorToolbar({
  scope,
  templateName,
  width,
  height,
  presetName,
  saveStatus,
  pastCount,
  futureCount,
  onBack,
  onNewTemplate,
  onSave,
  onSaveAndSync,
  onUploadFrame,
  onUndo,
  onRedo,
  syncing,
}: {
  scope: "local" | "cloud";
  templateName: string;
  width: number;
  height: number;
  presetName: string;
  saveStatus: "saved" | "unsaved" | "saving";
  pastCount: number;
  futureCount: number;
  onBack: () => void;
  onNewTemplate: () => void;
  onSave: () => void;
  onSaveAndSync?: () => void;
  onUploadFrame: () => void;
  onUndo: () => void;
  onRedo: () => void;
  syncing?: boolean;
}) {
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [editMenuOpen, setEditMenuOpen] = useState(false);

  return (
    <header className="editor-topbar">
      <div className="editor-topbar-left">
        <button
          type="button"
          className="ed-btn ed-btn-ghost"
          onClick={onBack}
          title="Kembali ke Daftar Template"
        >
          <ArrowLeft size={16} />
          <span>Kembali</span>
        </button>

        <div className="editor-topbar-divider" />

        <div className="menu-dropdown" onMouseLeave={() => setFileMenuOpen(false)}>
          <button
            type="button"
            className="menu-dropdown-button"
            onPointerDown={() => setFileMenuOpen((prev) => !prev)}
          >
            File
          </button>
          {fileMenuOpen && (
            <div
              className="menu-dropdown-content"
              onClick={() => setFileMenuOpen(false)}
            >
              <button
                type="button"
                className="menu-dropdown-item"
                onClick={onNewTemplate}
              >
                Template Baru (Wizard)...
              </button>
              <button
                type="button"
                className="menu-dropdown-item"
                onClick={onUploadFrame}
              >
                Unggah Frame...
              </button>
              <div className="menu-divider" />
              <button
                type="button"
                className="menu-dropdown-item"
                onClick={onSave}
                style={{ color: "#10b981", fontWeight: 700 }}
              >
                Simpan Template
                <span style={{ opacity: 0.55, float: "right" }}>⌘S</span>
              </button>
            </div>
          )}
        </div>

        <div className="menu-dropdown" onMouseLeave={() => setEditMenuOpen(false)}>
          <button
            type="button"
            className="menu-dropdown-button"
            onPointerDown={() => setEditMenuOpen((prev) => !prev)}
          >
            Edit
          </button>
          {editMenuOpen && (
            <div
              className="menu-dropdown-content"
              onClick={() => setEditMenuOpen(false)}
            >
              <button
                type="button"
                className="menu-dropdown-item"
                disabled={pastCount === 0}
                onClick={onUndo}
              >
                Undo <span style={{ opacity: 0.55, float: "right" }}>⌘Z</span>
              </button>
              <button
                type="button"
                className="menu-dropdown-item"
                disabled={futureCount === 0}
                onClick={onRedo}
              >
                Redo <span style={{ opacity: 0.55, float: "right" }}>⇧⌘Z</span>
              </button>
            </div>
          )}
        </div>

        <div className="editor-topbar-title">
          <strong>{templateName || "Untitled Template"}</strong>
          <span className="editor-scope-pill">
            {scope === "local" ? (
              <>
                <HardDrive size={12} />
                <span>Lokal / Kiosk</span>
              </>
            ) : (
              <>
                <Cloud size={12} />
                <span>Cloud Publik</span>
              </>
            )}
          </span>
          <span className="editor-meta-pill">
            {width} × {height} px · {presetName}
          </span>
        </div>
      </div>

      <div className="editor-topbar-right">
        <span className={`editor-save-badge is-${saveStatus}`}>
          {saveStatus === "saving"
            ? "Menyimpan..."
            : saveStatus === "saved"
              ? "Tersimpan"
              : "Belum disimpan"}
        </span>

        <button
          type="button"
          className="ed-btn ed-btn-icon"
          title="Undo (⌘Z)"
          onClick={onUndo}
          disabled={pastCount === 0}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="ed-btn ed-btn-icon"
          title="Redo (⇧⌘Z)"
          onClick={onRedo}
          disabled={futureCount === 0}
        >
          <Redo2 size={16} />
        </button>

        {scope === "local" && onSaveAndSync && (
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            disabled={saveStatus === "saving" || syncing}
            onClick={onSaveAndSync}
          >
            <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
            <span>Simpan &amp; Sinkronkan</span>
          </button>
        )}

        <button
          type="button"
          className="ed-btn ed-btn-primary"
          disabled={saveStatus === "saving"}
          onClick={onSave}
        >
          <Save size={14} />
          <span>{saveStatus === "saving" ? "Menyimpan..." : "Simpan"}</span>
        </button>
      </div>
    </header>
  );
}
