"use client";

import React from "react";

export function SaveSuccessModal({
  isOpen,
  scope,
  onContinue,
  onGoTemplates,
  onSyncKiosk,
  syncing,
}: {
  isOpen: boolean;
  scope: "local" | "cloud";
  onContinue: () => void;
  onGoTemplates: () => void;
  onSyncKiosk?: () => void;
  syncing?: boolean;
}) {
  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.6)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backdropFilter: "blur(3px)",
      }}
    >
      <div
        style={{
          background: "hsl(var(--card))",
          color: "hsl(var(--foreground))",
          padding: "24px",
          borderRadius: "14px",
          maxWidth: "440px",
          width: "90vw",
          border: "1px solid hsl(var(--border))",
          boxShadow: "0 20px 48px rgba(0,0,0,0.28)",
        }}
      >
        <h3 style={{ margin: "0 0 10px 0", fontSize: "18px", fontWeight: 700 }}>
          Template Tersimpan
        </h3>
        <p
          style={{
            margin: "0 0 22px 0",
            fontSize: "14px",
            lineHeight: 1.5,
            color: "hsl(var(--muted-foreground))",
          }}
        >
          {scope === "local"
            ? "Template Lokal / Kiosk berhasil disimpan ke ruang kerja tenant Anda. Anda dapat langsung mengirimnya ke perangkat kiosk sekarang."
            : "Template Cloud berhasil disimpan ke akun Anda dan akan tampil di katalog iBooth."}
        </p>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            onClick={onContinue}
          >
            Lanjut Edit
          </button>
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            onClick={onGoTemplates}
          >
            Daftar Template
          </button>
          {scope === "local" && onSyncKiosk && (
            <button
              type="button"
              className="ed-btn ed-btn-primary"
              disabled={syncing}
              onClick={onSyncKiosk}
            >
              {syncing ? "Menyinkronkan..." : "Sinkronkan ke Kiosk"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
