"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SETTINGS_TABS = [
  { href: "/dashboard/settings", label: "Merchant & Harga" },
  { href: "/dashboard/settings/payment", label: "Pembayaran" },
  { href: "/dashboard/settings/vouchers", label: "Promo & Voucher" },
  { href: "/dashboard/settings/alerts", label: "Notifikasi" },
  { href: "/dashboard/settings/team", label: "Tim & Akses" },
];

export function SettingsMobileTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Submenu Pengaturan"
      className="mb-5 flex gap-2 overflow-x-auto pb-1 md:hidden"
    >
      {SETTINGS_TABS.map((tab) => {
        const active =
          tab.href === "/dashboard/settings"
            ? pathname === tab.href
            : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`touch-filter-pill shrink-0 whitespace-nowrap ${
              active ? "is-active" : ""
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
