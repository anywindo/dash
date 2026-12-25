"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export function HigSettingsPane({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-6", className)}>{children}</div>
  );
}

export function HigSettingsHeader({
  icon,
  title,
  subtitle,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center justify-between gap-4",
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        {icon && <div className="hig-pane-icon">{icon}</div>}
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
            {title}
          </h1>
          {subtitle && (
            <p className="m-0 text-[13px] leading-snug text-muted-foreground">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && (
        <div className="flex shrink-0 items-center gap-2">{action}</div>
      )}
    </header>
  );
}

export function HigSettingsSection({
  title,
  action,
  footer,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 px-3">
          {title && (
            <h2 className="m-0 text-[12px] font-bold uppercase tracking-[0.04em] text-muted-foreground">
              {title}
            </h2>
          )}
          {action && (
            <div className="flex items-center gap-2">{action}</div>
          )}
        </div>
      )}
      <div className="hig-group">{children}</div>
      {footer && (
        <p className="m-0 px-3 text-[12px] leading-relaxed text-muted-foreground">
          {footer}
        </p>
      )}
    </section>
  );
}

export function HigSettingsRow({
  label,
  description,
  htmlFor,
  icon,
  stacked = false,
  align = "center",
  children,
  className,
}: {
  label?: React.ReactNode;
  description?: React.ReactNode;
  htmlFor?: string;
  icon?: React.ReactNode;
  stacked?: boolean;
  align?: "center" | "start";
  children?: React.ReactNode;
  className?: string;
}) {
  const LabelTag = htmlFor ? "label" : "span";

  return (
    <div
      className={cn(
        "hig-row",
        stacked && "hig-row--stacked",
        align === "start" && "hig-row--align-start",
        className
      )}
    >
      {(label || description || icon) && (
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {icon && (
            <span className="mt-0.5 inline-flex shrink-0 items-center text-primary">
              {icon}
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-0.5 text-left">
            {label && (
              <LabelTag
                {...(htmlFor ? { htmlFor } : {})}
                className={cn(
                  "text-sm font-medium leading-snug text-foreground",
                  htmlFor && "cursor-pointer"
                )}
              >
                {label}
              </LabelTag>
            )}
            {description && (
              <span className="text-xs leading-snug text-muted-foreground">
                {description}
              </span>
            )}
          </div>
        </div>
      )}
      {children != null && (
        <div
          className={cn(
            "flex shrink-0 items-center gap-2",
            stacked
              ? "w-full flex-col items-stretch justify-start"
              : "w-full justify-start sm:w-auto sm:justify-end"
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function HigSegmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  size = "sm",
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const isToolbar = size === "md";
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("hig-segmented", isToolbar && "h-10", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "rounded-[7px] font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isToolbar
                ? "h-full px-3.5 text-sm"
                : "px-3 py-1.5 text-xs",
              active
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function HigSwitch({
  id,
  checked = false,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  id?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn("hig-switch", checked && "is-checked")}
      onClick={() => {
        if (!disabled && onChange) {
          onChange(!checked);
        }
      }}
    >
      <span className="hig-switch-thumb" />
    </button>
  );
}
