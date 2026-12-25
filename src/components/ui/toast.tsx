"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";

export type ToastType = "info" | "success" | "warning" | "error";

interface ToastState {
  message: string;
  type: ToastType;
  visible: boolean;
  id: number;
}

const TOAST_COLORS: Record<
  "light" | "dark",
  Record<
    ToastType,
    {
      bg1: string;
      bg2: string;
      color: string;
      border: string;
      textShadow: string;
    }
  >
> = {
  light: {
    info: {
      bg1: "#fcfdff",
      bg2: "#e6ebf1",
      color: "#334155",
      border: "#cbd5e1",
      textShadow: "0 1px 0 rgba(255,255,255,0.9)",
    },
    success: {
      bg1: "#f0fdf4",
      bg2: "#dcfce7",
      color: "#166534",
      border: "#bbf7d0",
      textShadow: "0 1px 0 rgba(255,255,255,0.8)",
    },
    warning: {
      bg1: "#fffbeb",
      bg2: "#fef3c7",
      color: "#92400e",
      border: "#fde68a",
      textShadow: "0 1px 0 rgba(255,255,255,0.9)",
    },
    error: {
      bg1: "#fef2f2",
      bg2: "#fee2e2",
      color: "#991b1b",
      border: "#fecaca",
      textShadow: "0 1px 0 rgba(255,255,255,0.8)",
    },
  },
  dark: {
    info: {
      bg1: "#334155",
      bg2: "#1e293b",
      color: "#f8fafc",
      border: "#475569",
      textShadow: "0 -1px 1px rgba(0,0,0,0.6)",
    },
    success: {
      bg1: "#166534",
      bg2: "#14532d",
      color: "#f0fdf4",
      border: "#22c55e",
      textShadow: "0 -1px 1px rgba(0,0,0,0.6)",
    },
    warning: {
      bg1: "#92400e",
      bg2: "#78350f",
      color: "#fffbeb",
      border: "#f59e0b",
      textShadow: "0 -1px 1px rgba(0,0,0,0.6)",
    },
    error: {
      bg1: "#991b1b",
      bg2: "#7f1d1d",
      color: "#fef2f2",
      border: "#ef4444",
      textShadow: "0 -1px 1px rgba(0,0,0,0.6)",
    },
  },
};

const ICONS: Record<ToastType, React.ReactNode> = {
  info: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  ),
  success: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  warning: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
  error: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  ),
};

const INITIAL_STATE: ToastState = {
  message: "",
  type: "info",
  visible: false,
  id: 0,
};

let toastState: ToastState = INITIAL_STATE;
let toastCounter = 0;
let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ToastState {
  return toastState;
}

function getServerSnapshot(): ToastState {
  return INITIAL_STATE;
}

export function showToast(message: string, type: ToastType = "info") {
  toastCounter += 1;
  toastState = {
    message,
    type,
    visible: true,
    id: toastCounter,
  };
  emitChange();

  if (toastTimeoutId) {
    clearTimeout(toastTimeoutId);
  }

  toastTimeoutId = setTimeout(() => {
    toastState = { ...toastState, visible: false };
    toastTimeoutId = null;
    emitChange();
  }, 5000);
}

export function hideToast() {
  if (toastTimeoutId) {
    clearTimeout(toastTimeoutId);
    toastTimeoutId = null;
  }
  if (toastState.visible) {
    toastState = { ...toastState, visible: false };
    emitChange();
  }
}

export function useToast() {
  return { showToast, hideToast };
}

export function Toast() {
  const { message, type, visible, id } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
  const [theme, setTheme] = useState<"light" | "dark">("light");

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

  useEffect(() => {
    if (visible && message) {
      try {
        const audio = new Audio("/sounds/notif.mp3");
        audio.play().catch((err) => {
          console.warn("Toast sound play blocked by browser autoplay policy:", err);
        });
      } catch (err) {
        console.error("Failed to play toast notification sound:", err);
      }
    }
  }, [id, visible, message]);

  if (!visible) return null;

  const styleColors = TOAST_COLORS[theme]?.[type] ?? TOAST_COLORS.light.info;

  return (
    <div
      key={id}
      className="ibooth-toast"
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: "74px",
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        alignItems: "center",
        gap: "8px",
        maxWidth: "calc(100vw - 32px)",
        background: `linear-gradient(180deg, ${styleColors.bg1} 0%, ${styleColors.bg2} 100%)`,
        color: styleColors.color,
        border: `1px solid ${styleColors.border}`,
        borderTopColor:
          theme === "dark"
            ? "rgba(255,255,255,0.15)"
            : "rgba(255,255,255,0.8)",
        padding: "12px 28px",
        borderRadius: "24px",
        boxShadow:
          theme === "dark"
            ? "0 10px 25px rgba(0,0,0,0.5), 0 3px 6px rgba(0,0,0,0.3), inset 0 1px 1px rgba(255,255,255,0.1)"
            : "0 10px 25px rgba(0,0,0,0.1), 0 3px 6px rgba(0,0,0,0.05), inset 0 1px 1px rgba(255,255,255,0.8)",
        textShadow: styleColors.textShadow,
        zIndex: 9999,
        fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
        fontSize: "14px",
        fontWeight: 600,
        lineHeight: "1.5",
        whiteSpace: "pre-line",
        textAlign: "center",
      }}
    >
      {ICONS[type] || ICONS.info}
      <span>{message}</span>
    </div>
  );
}
