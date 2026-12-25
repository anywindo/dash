"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  MonitorSmartphone,
  ReceiptText,
  Settings,
  LogOut,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  Sidebar,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
} from "@/components/ui/sidebar";

const NAV_ITEMS = [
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
    href: "/dashboard/transactions",
    label: "Transaksi",
    icon: ReceiptText,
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

  async function handleSwitchTenant(nextTenantId: string) {
    if (!nextTenantId || nextTenantId === activeTenantId) return;
    const res = await fetch("/api/tenant/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: nextTenantId }),
    });
    if (res.ok) {
      router.refresh();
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

          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3 md:px-6">
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              {tenants.length > 1 && activeTenantId ? (
                <select
                  aria-label="Pilih tenant aktif"
                  value={activeTenantId}
                  onChange={(e) => handleSwitchTenant(e.target.value)}
                  className="h-8 max-w-[220px] truncate rounded-[8px] border border-input bg-background px-2.5 text-xs font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.role})
                    </option>
                  ))}
                </select>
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
              className="shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar className="sticky top-[60px] hidden h-[calc(100vh-60px)] w-[300px] shrink-0 overflow-y-auto border-r border-border md:flex">
          <SidebarHeader
            title="Dashboard"
            description="Kontrol kiosk & pembayaran"
          />

          <SidebarGroup title="Menu" className="flex-1">
            {NAV_ITEMS.map((item) => {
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
        </Sidebar>

        <main className="min-w-0 flex-1 bg-background">
          <div className="min-h-[calc(100vh-60px)] px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-8">
            <div className="mx-auto max-w-5xl">{children}</div>
          </div>
        </main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card md:hidden">
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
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
