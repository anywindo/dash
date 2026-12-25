"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  CreditCard,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Maximize2,
  MonitorSmartphone,
  Palette,
  ReceiptText,
  ScrollText,
  Settings,
  Store,
  TicketPercent,
  Users,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  Sidebar,
  SidebarGroup,
  SidebarItem,
} from "@/components/ui/sidebar";

const OPERATIONAL_ITEMS = [
  {
    href: "/dashboard",
    label: "Ringkasan",
    icon: LayoutDashboard,
  },
  {
    href: "/dashboard/devices",
    label: "Perangkat",
    icon: MonitorSmartphone,
  },
  {
    href: "/dashboard/kiosk",
    label: "Mode Kiosk",
    icon: Maximize2,
  },
  {
    href: "/dashboard/branding",
    label: "Branding & Sambutan",
    icon: Palette,
  },
  {
    href: "/dashboard/templates",
    label: "Template & Editor",
    icon: LayoutTemplate,
  },
  {
    href: "/dashboard/transactions",
    label: "Transaksi",
    icon: ReceiptText,
  },
  {
    href: "/dashboard/outputs",
    label: "Output Foto",
    icon: Images,
  },
  {
    href: "/dashboard/logs",
    label: "Log & Aktivitas",
    icon: ScrollText,
  },
];

const SETTINGS_ITEMS = [
  {
    href: "/dashboard/settings",
    label: "Merchant & Harga",
    icon: Store,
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

const MOBILE_NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Ringkasan",
    icon: LayoutDashboard,
  },
  {
    href: "/dashboard/devices",
    label: "Perangkat",
    icon: MonitorSmartphone,
  },
  {
    href: "/dashboard/kiosk",
    label: "Mode Kiosk",
    icon: Maximize2,
  },
  {
    href: "/dashboard/branding",
    label: "Branding",
    icon: Palette,
  },
  {
    href: "/dashboard/templates",
    label: "Template",
    icon: LayoutTemplate,
  },
  {
    href: "/dashboard/transactions",
    label: "Transaksi",
    icon: ReceiptText,
  },
  {
    href: "/dashboard/outputs",
    label: "Output",
    icon: Images,
  },
  {
    href: "/dashboard/logs",
    label: "Log",
    icon: ScrollText,
  },
  {
    href: "/dashboard/settings",
    label: "Pengaturan",
    icon: Settings,
  },
];

export interface TenantOption {
  id: string;
  name: string;
  role: string;
}

export function DashboardNavShell({
  merchantName,
  activeTenantId,
  tenants = [],
  children,
}: {
  merchantName: string;
  activeTenantId?: string;
  tenants?: TenantOption[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isFullBleedEditor = pathname.startsWith("/dashboard/templates/editor");
  const [selectedTenantId, setSelectedTenantId] = useState(
    activeTenantId ?? ""
  );
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    setSelectedTenantId(activeTenantId ?? "");
    setSwitching(false);
  }, [activeTenantId]);

  async function handleSwitchTenant(nextTenantId: string) {
    if (!nextTenantId || nextTenantId === selectedTenantId) return;
    const prev = selectedTenantId;
    setSelectedTenantId(nextTenantId);
    setSwitching(true);
    try {
      const res = await fetch("/api/tenant/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: nextTenantId }),
      });
      if (!res.ok) {
        setSelectedTenantId(prev);
        setSwitching(false);
        return;
      }
      router.refresh();
    } catch {
      setSelectedTenantId(prev);
      setSwitching(false);
    }
  }

  async function handleLogout() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 h-[60px] border-b border-border bg-card">
        <div className="flex h-full items-center justify-between gap-3 px-4 md:px-0">
          <div className="flex h-full min-w-0 items-center gap-3 md:w-[300px] md:shrink-0 md:border-r md:border-border md:px-5">
            <Link
              href="/dashboard"
              aria-label="iBooth Dash — Ringkasan"
              className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/favicon-96x96.png"
                alt=""
                aria-hidden="true"
                className="h-[30px] w-[30px] rounded-[8px] object-contain"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ibootlogo-cb.png"
                alt="iBooth"
                className="h-6 w-auto dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ibootlogo-w.png"
                alt="iBooth"
                className="hidden h-6 w-auto dark:block"
              />
            </Link>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:px-6">
            <div className="hidden min-w-0 flex-col md:flex">
              <span className="truncate text-[15px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
                Dashboard
              </span>
              <span className="truncate text-xs leading-tight text-muted-foreground">
                Kontrol kiosk &amp; pembayaran
              </span>
            </div>

            <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-2.5">
              <div className="hidden min-w-0 items-center gap-2 sm:flex">
                {tenants.length > 1 && activeTenantId ? (
                  <div className="relative">
                    <select
                      aria-label="Pilih tenant aktif"
                      value={selectedTenantId}
                      disabled={switching}
                      onChange={(e) => handleSwitchTenant(e.target.value)}
                      className="h-10 max-w-[240px] cursor-pointer appearance-none truncate rounded-[10px] border border-input bg-card pl-3.5 pr-9 text-sm font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.role})
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                  </div>
                ) : (
                  <span className="truncate text-sm font-bold tracking-tight text-foreground">
                    {merchantName}
                  </span>
                )}
              </div>
              <ThemeToggle />
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="h-10 shrink-0 rounded-[10px] px-3.5"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Keluar</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar className="sticky top-[60px] hidden h-[calc(100vh-60px)] w-[300px] shrink-0 overflow-y-auto border-r border-border md:flex">
          <SidebarGroup title="Operasional">
            {OPERATIONAL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              return (
                <SidebarItem
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  active={active}
                  icon={<Icon className="h-[18px] w-[18px]" />}
                />
              );
            })}
          </SidebarGroup>

          <SidebarGroup title="Pengaturan" className="flex-1">
            {SETTINGS_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard/settings"
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
              return (
                <SidebarItem
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  active={active}
                  icon={<Icon className="h-[18px] w-[18px]" />}
                />
              );
            })}
          </SidebarGroup>
        </Sidebar>

        <main className="min-w-0 flex-1 bg-background">
          {isFullBleedEditor ? (
            <div className="h-[calc(100vh-60px)] overflow-hidden">{children}</div>
          ) : (
            <div className="min-h-[calc(100vh-60px)] px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-8">
              <div className="mx-auto max-w-5xl">{children}</div>
            </div>
          )}
        </main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card md:hidden">
        <div className="grid grid-cols-5">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.4]")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
