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
        "flex h-[72px] shrink-0 flex-col justify-center border-b border-border px-5",
        className
      )}
      {...props}
    >
      {title && (
        <h1 className="m-0 text-[18px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
          {title}
        </h1>
      )}
      {description && (
        <p className="mt-1 text-xs leading-snug text-muted-foreground">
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
        "border-b border-border px-5 py-4 last:border-b-0",
        className
      )}
      {...props}
    >
      {title && (
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.5px] text-muted-foreground">
          {title}
        </h2>
      )}
      <div className="flex flex-col gap-1">{children}</div>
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
    "flex min-h-[54px] w-full flex-col justify-center gap-1 rounded-xl px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
    active ? "bg-accent" : "hover:bg-secondary",
    className
  );

  const body = (
    <>
      <span
        className={cn(
          "flex items-center gap-3 text-[15px] font-semibold",
          active ? "text-accent-foreground" : "text-foreground"
        )}
      >
        {icon && (
          <span
            className={cn(
              "flex shrink-0",
              active ? "text-primary" : "text-inherit"
            )}
          >
            {icon}
          </span>
        )}
        <span>{title}</span>
      </span>
      {description && (
        <span className="pl-[30px] text-xs leading-snug text-muted-foreground">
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
