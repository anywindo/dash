"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Images,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  LogOut,
  Maximize2,
  MonitorSmartphone,
  Palette,
  ReceiptText,
  ScrollText,
  Store,
  TicketPercent,
  Users,
  X,
  type LucideIcon,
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

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "operational",
    title: "Operasional",
    items: [
      {
        href: "/dashboard",
        label: "Ringkasan",
        icon: LayoutDashboard,
        exact: true,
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
    ],
  },
  {
    id: "kiosk",
    title: "Kiosk & Konten",
    items: [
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
        href: "/dashboard/terms",
        label: "Syarat Kiosk",
        icon: FileText,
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
    ],
  },
  {
    id: "commerce",
    title: "Bisnis & Pembayaran",
    items: [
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
    ],
  },
  {
    id: "system",
    title: "Sistem & Tim",
    items: [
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
      {
        href: "/dashboard/logs",
        label: "Log & Aktivitas",
        icon: ScrollText,
      },
    ],
  },
];

const MOBILE_PRIMARY_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Ringkasan",
    icon: LayoutDashboard,
    exact: true,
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
    href: "/dashboard/templates",
    label: "Template",
    icon: LayoutTemplate,
  },
];

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeSheetButtonRef = useRef<HTMLButtonElement>(null);

  const closeMobileMenu = useCallback(
    ({ restoreFocus = false }: { restoreFocus?: boolean } = {}) => {
      setMobileMenuOpen(false);
      if (restoreFocus) {
        requestAnimationFrame(() => {
          menuButtonRef.current?.focus();
        });
      }
    },
    []
  );

  useEffect(() => {
    setSelectedTenantId(activeTenantId ?? "");
    setSwitching(false);
  }, [activeTenantId]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const rafId = requestAnimationFrame(() => {
      closeSheetButtonRef.current?.focus();
    });
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeMobileMenu({ restoreFocus: true });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  let activePageTitle = "Dashboard";
  let activeGroupTitle = "Kontrol kiosk & pembayaran";
  for (const group of NAV_GROUPS) {
    const matched = group.items.find((item) => isNavItemActive(pathname, item));
    if (matched) {
      activePageTitle = matched.label;
      activeGroupTitle = group.title;
      break;
    }
  }
  const isPrimaryMobileActive = MOBILE_PRIMARY_ITEMS.some((item) =>
    isNavItemActive(pathname, item)
  );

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
    await supabase.auth.signOut({ scope: "local" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 h-14 border-b border-border bg-card/90 backdrop-blur-md md:h-[60px] md:bg-card md:backdrop-blur-none">
        <div className="flex h-full items-center justify-between gap-2.5 px-3.5 md:gap-3 md:px-0">
          <div className="flex h-full min-w-0 items-center gap-2.5 md:w-[260px] md:shrink-0 md:gap-3 md:border-r md:border-border md:px-4">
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
                className="h-8 w-8 rounded-[9px] object-contain md:h-[30px] md:w-[30px] md:rounded-[8px]"
              />
              <span className="hidden items-center md:inline-flex">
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
              </span>
            </Link>

            <div className="flex min-w-0 flex-col md:hidden">
              <span className="truncate text-[15px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
                {activePageTitle}
              </span>
              <span className="truncate text-[11.5px] font-medium leading-tight text-muted-foreground">
                {merchantName}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:px-6">
            <div className="hidden min-w-0 flex-col md:flex">
              <span className="truncate text-[15px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
                {activePageTitle}
              </span>
              <span className="truncate text-xs leading-tight text-muted-foreground">
                {activeGroupTitle}
              </span>
            </div>

            <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-2.5">
              <div className="hidden min-w-0 items-center gap-2 md:flex">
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
              <ThemeToggle className="h-9 w-9 md:h-10 md:w-10" />
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="hidden h-10 shrink-0 rounded-[10px] px-3.5 md:inline-flex"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar className="sticky top-[60px] hidden h-[calc(100vh-60px)] w-[260px] shrink-0 overflow-y-auto border-r border-border md:flex">
          {NAV_GROUPS.map((group, idx) => (
            <SidebarGroup
              key={group.id}
              title={group.title}
              className={idx === NAV_GROUPS.length - 1 ? "flex-1" : undefined}
            >
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <SidebarItem
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    active={isNavItemActive(pathname, item)}
                    icon={<Icon className="h-[17px] w-[17px]" />}
                  />
                );
              })}
            </SidebarGroup>
          ))}
          <div className="mt-auto border-t border-border/70 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
            <Link href="/legal" className="font-semibold hover:text-foreground">
              Dokumen hukum
            </Link>
            <span aria-hidden="true"> · </span>
            <Link href="/legal/privacy" className="hover:text-foreground">
              Privasi
            </Link>
          </div>
        </Sidebar>

        <main className="min-w-0 flex-1 bg-background">
          {isFullBleedEditor ? (
            <div className="h-[calc(100dvh-56px-64px-env(safe-area-inset-bottom))] overflow-hidden md:h-[calc(100vh-60px)]">
              {children}
            </div>
          ) : (
            <div className="min-h-[calc(100dvh-56px)] px-4 py-5 pb-[calc(84px+env(safe-area-inset-bottom))] sm:px-8 sm:py-8 md:min-h-[calc(100vh-60px)] md:pb-8">
              <div className="mx-auto max-w-5xl">{children}</div>
            </div>
          )}
        </main>
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            aria-hidden="true"
            onClick={() => closeMobileMenu({ restoreFocus: true })}
            className="mobile-backdrop-in absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <div
            id="mobile-nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Menu Navigasi Dashboard"
            className="mobile-sheet-up absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-[22px] border-t border-border bg-card shadow-2xl"
          >
            <div className="mx-auto mb-1 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border" />

            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 px-4 pb-3 pt-1">
              <div className="min-w-0 flex-1">
                {tenants.length > 1 && activeTenantId ? (
                  <div className="relative">
                    <select
                      aria-label="Pilih tenant aktif"
                      value={selectedTenantId}
                      disabled={switching}
                      onChange={(e) => handleSwitchTenant(e.target.value)}
                      className="h-10 w-full cursor-pointer appearance-none truncate rounded-[10px] border border-input bg-background pl-3.5 pr-9 text-sm font-semibold text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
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
                  <div className="flex flex-col">
                    <span className="truncate text-[15px] font-bold leading-tight text-foreground">
                      {merchantName}
                    </span>
                    <span className="text-xs leading-tight text-muted-foreground">
                      Menu Navigasi
                    </span>
                  </div>
                )}
              </div>

              <button
                ref={closeSheetButtonRef}
                type="button"
                aria-label="Tutup menu navigasi"
                onClick={() => closeMobileMenu({ restoreFocus: true })}
                className="touch-target inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
              {NAV_GROUPS.map((group) => (
                <section key={group.id}>
                  <h2 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    {group.title}
                  </h2>
                  <div className="divide-y divide-border/60 overflow-hidden rounded-[14px] border border-border/80 bg-background/60">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isNavItemActive(pathname, item);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => closeMobileMenu()}
                          className={cn(
                            "touch-target flex min-h-[46px] items-center justify-between gap-3 px-3.5 py-2.5 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            active
                              ? "bg-[var(--accent-bg)] font-semibold text-primary"
                              : "font-medium text-foreground active:bg-secondary"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              aria-hidden="true"
                              className={cn(
                                "h-[18px] w-[18px] shrink-0",
                                active
                                  ? "text-primary"
                                  : "text-muted-foreground"
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {active ? (
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-full bg-primary"
                            />
                          ) : (
                            <ChevronRight
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-muted-foreground/60"
                            />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <div className="shrink-0 border-t border-border/70 bg-card px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3">
              <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <Link href="/legal" onClick={() => closeMobileMenu()} className="font-semibold hover:text-foreground">
                  Dokumen hukum
                </Link>
                <Link href="/legal/privacy" onClick={() => closeMobileMenu()} className="hover:text-foreground">
                  Privasi
                </Link>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="touch-action-btn touch-action-danger"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Keluar dari Akun</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigasi utama mobile"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border/80 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 px-1.5 pb-1 pt-1.5">
          {MOBILE_PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="touch-target flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    active
                      ? "bg-[var(--accent-bg)] text-primary"
                      : "text-muted-foreground"
                  )}
                >
                  <Icon
                    aria-hidden="true"
                    className={cn("h-[19px] w-[19px]", active && "stroke-[2.3]")}
                  />
                </span>
                <span
                  className={cn(
                    "truncate",
                    active
                      ? "font-semibold text-primary"
                      : "font-medium text-muted-foreground"
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-controls="mobile-nav-sheet"
            aria-expanded={mobileMenuOpen}
            aria-label="Menu lainnya"
            className="touch-target flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                mobileMenuOpen || !isPrimaryMobileActive
                  ? "bg-[var(--accent-bg)] text-primary"
                  : "text-muted-foreground"
              )}
            >
              {mobileMenuOpen ? (
                <X aria-hidden="true" className="h-[19px] w-[19px] stroke-[2.3]" />
              ) : (
                <LayoutGrid
                  aria-hidden="true"
                  className={cn(
                    "h-[19px] w-[19px]",
                    !isPrimaryMobileActive && "stroke-[2.3]"
                  )}
                />
              )}
            </span>
            <span
              className={cn(
                "truncate",
                mobileMenuOpen || !isPrimaryMobileActive
                  ? "font-semibold text-primary"
                  : "font-medium text-muted-foreground"
              )}
            >
              Menu
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
