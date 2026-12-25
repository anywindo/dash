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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
    description: "Status mesin & omzet hari ini",
    icon: LayoutDashboard,
  },
  {
    href: "/dashboard/devices",
    label: "Perangkat",
    description: "Monitor, maintenance, lisensi",
    icon: MonitorSmartphone,
  },
  {
    href: "/dashboard/transactions",
    label: "Transaksi",
    description: "Log pembayaran QRIS",
    icon: ReceiptText,
  },
  {
    href: "/dashboard/settings",
    label: "Pengaturan",
    description: "Harga sesi & Midtrans BYOK",
    icon: Settings,
  },
];

export function DashboardNavShell({
  merchantName,
  role,
  userEmail,
  children,
}: {
  merchantName: string;
  role: string;
  userEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/dashboard"
              aria-label="iBooth Dash — Ringkasan"
              className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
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
            <span className="hidden h-7 w-px bg-border sm:block" aria-hidden />
            <span className="hidden rounded-[10px] border border-border bg-background px-3 py-1.5 text-sm font-bold tracking-tight sm:inline-flex">
              Dash
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <div className="flex items-center justify-end gap-2">
                <span className="truncate text-sm font-bold tracking-tight">
                  {merchantName}
                </span>
                <Badge variant="secondary">{role}</Badge>
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                {userEmail}
              </p>
            </div>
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
        <Sidebar className="sticky top-16 hidden h-[calc(100vh-4rem)] w-[300px] shrink-0 overflow-y-auto border-r border-border md:flex">
          <SidebarHeader
            title="iBooth Dash"
            description="Kontrol kiosk & pembayaran QRIS"
          />

          <SidebarGroup title="Menu">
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
                  description={item.description}
                  active={active}
                  icon={<Icon className="h-[18px] w-[18px]" />}
                />
              );
            })}
          </SidebarGroup>

          <SidebarGroup title="Akun">
            <div className="rounded-[10px] border border-border bg-background px-3 py-2.5">
              <p className="truncate text-sm font-semibold">{merchantName}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {userEmail}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="mt-1 w-full justify-start"
            >
              <LogOut className="h-4 w-4" />
              Keluar dari akun
            </Button>
          </SidebarGroup>
        </Sidebar>

        <main className="min-w-0 flex-1">
          <div className="workspace-dots min-h-[calc(100vh-4rem)] px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-8">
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
