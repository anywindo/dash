import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Sidebar({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <aside
      className={cn("flex flex-col bg-card", className)}
      {...props}
    >
      {children}
    </aside>
  );
}

export function SidebarHeader({
  className,
  title,
  description,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  title?: string;
  description?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[82px] shrink-0 flex-col justify-center border-b border-border px-5 py-4",
        className
      )}
      {...props}
    >
      {title && (
        <h1 className="m-0 text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
          {title}
        </h1>
      )}
      {description && (
        <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
          {description}
        </p>
      )}
      {children}
    </div>
  );
}

export function SidebarGroup({
  className,
  title,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { title?: string }) {
  return (
    <div
      className={cn(
        "border-b border-border/60 px-3 py-3 last:border-b-0",
        className
      )}
      {...props}
    >
      {title && (
        <h2 className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground/80">
          {title}
        </h2>
      )}
      <div className="flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

export function SidebarItem({
  className,
  icon,
  title,
  description,
  active = false,
  href,
  onClick,
}: {
  className?: string;
  icon?: React.ReactNode;
  title: string;
  description?: string;
  active?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const classes = cn(
    "flex min-h-[36px] w-full flex-col justify-center gap-1 rounded-[10px] px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
    active
      ? "ui-sidebar-item-active bg-[var(--accent-bg)]"
      : "hover:bg-secondary/80",
    className
  );

  const body = (
    <>
      <span
        className={cn(
          "flex items-center gap-2.5 text-[13.5px]",
          active ? "font-semibold text-primary" : "font-medium text-foreground"
        )}
      >
        {icon && <span className="hig-sidebar-icon">{icon}</span>}
        <span>{title}</span>
      </span>
      {description && (
        <span className="pl-[32px] text-xs leading-snug text-muted-foreground">
          {description}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={classes}
      >
        {body}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={classes}>
      {body}
    </button>
  );
}
