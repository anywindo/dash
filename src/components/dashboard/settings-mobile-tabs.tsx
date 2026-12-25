"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CreditCard,
  Store,
  TicketPercent,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const SETTINGS_TABS: Array<{
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}> = [
  {
    href: "/dashboard/settings",
    label: "Merchant & Harga",
    icon: Store,
    exact: true,
  },
  {
    href: "/dashboard/settings/payment",
    label: "Pembayaran",
    icon: CreditCard,
  },
  {
    href: "/dashboard/settings/vouchers",
    label: "Promo & Voucher",
    icon: TicketPercent,
  },
  {
    href: "/dashboard/settings/alerts",
    label: "Notifikasi & Alert",
    icon: Bell,
  },
  {
    href: "/dashboard/settings/team",
    label: "Tim & Akses",
    icon: Users,
  },
];

export function SettingsMobileTabs() {
  const pathname = usePathname();
  const activeTabRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [pathname]);

  return (
    <nav
      aria-label="Submenu Pengaturan"
      className="no-scrollbar -mx-4 mb-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1 md:hidden"
    >
      {SETTINGS_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            ref={active ? activeTabRef : undefined}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "touch-target inline-flex min-h-[40px] shrink-0 snap-center items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
