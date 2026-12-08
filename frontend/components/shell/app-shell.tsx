'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Activity, Bell, CalendarDays, ChevronsLeft, ChevronsRight, ClipboardCheck, GitMerge, LayoutDashboard, ListChecks, LogOut, Menu, Scale, UserCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { SimpleSelect } from '@/components/shared/simple-select'
import { EXTRA_CRUMBS, homeFor, navFor, type NavGroup } from '@/lib/navigation'
import { useStore } from '@/lib/store'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { BrandLockup, BrandMark } from './brand'

function SidebarNav({ groups, collapsed, onNavigate }: { groups: NavGroup[]; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-1">
          {!collapsed && <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">{g.label}</p>}
          {g.items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/')
            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-200 active:scale-[0.98]',
                  active ? 'bg-brand-gradient-soft text-sidebar-primary-foreground shadow-sm' : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  collapsed && 'justify-center px-0',
                )}
              >
                <item.icon className={cn('size-4 shrink-0 transition-transform duration-200 group-hover:scale-110', active ? 'text-primary-foreground' : 'text-sky/80')} aria-hidden />
                {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
              </Link>
            )
            return collapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger render={<div />}>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function NotificationBell() {
  const { myNotifications, markNotification, markAllNotifications } = useStore()
  const router = useRouter()
  const unread = myNotifications.filter((n) => !n.read).length
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon" className="relative" aria-label={`Notifikasi, ${unread} belum dibaca`} />}>
        <Bell className="size-4.5" />
        {unread > 0 && <span className="animate-pulse-ring absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-risk-st text-[9px] font-bold text-primary-foreground">{unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[calc(100vw-2rem)] max-w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifikasi</p>
          <button type="button" onClick={markAllNotifications} className="text-xs font-medium text-brand hover:underline">Tandai semua dibaca</button>
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {myNotifications.length === 0 && <li className="px-4 py-6 text-center text-xs text-muted-foreground">Tidak ada notifikasi.</li>}
          {myNotifications.slice(0, 6).map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => { markNotification(n.id); router.push(n.href) }}
                className={cn('flex w-full flex-col gap-0.5 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-accent', !n.read && 'bg-pale/60')}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  {!n.read && <span className="size-1.5 rounded-full bg-brand-2" aria-hidden />}
                  {n.title}
                </span>
                <span className="text-xs leading-relaxed text-muted-foreground">{n.body}</span>
                <span className="text-[10px] text-subtle">{formatDateTime(n.ts)}</span>
              </button>
            </li>
          ))}
        </ul>
        <Link href="/notifikasi" className="block border-t px-4 py-2.5 text-center text-xs font-medium text-brand hover:bg-accent">Lihat semua notifikasi</Link>
      </PopoverContent>
    </Popover>
  )
}

function Breadcrumbs({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname()
  const crumbs = useMemo(() => {
    const flat = groups.flatMap((g) => g.items)
    const match = flat.filter((i) => pathname === i.href || pathname.startsWith(i.href + '/')).sort((a, b) => b.href.length - a.href.length)[0]
    const out: { label: string; href?: string }[] = []
    if (match) out.push({ label: match.label, href: match.href })
    if (EXTRA_CRUMBS[pathname]) out.push({ label: EXTRA_CRUMBS[pathname] })
    else if (match && pathname !== match.href) out.push({ label: 'Detail' })
    return out
  }, [groups, pathname])
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs text-muted-foreground md:flex">
      <span>SIMARI THB</span>
      {crumbs.map((c, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1.5">
          <span aria-hidden>/</span>
          {c.href && i < crumbs.length - 1 ? (
            <Link href={c.href} className="truncate hover:text-foreground">{c.label}</Link>
          ) : (
            <span className="truncate font-medium text-foreground">{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, logout, year, setYear, periods, risks, reports, contexts } = useStore()
  const router = useRouter()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!ready) return
    if (!user) router.replace('/login')
    else if (user.role === 'user' && pathname.startsWith('/admin')) router.replace('/unit/dashboard')
    else if (user.role === 'superadmin' && pathname.startsWith('/unit')) router.replace('/admin/dashboard')
  }, [ready, user, pathname, router])

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen">
        <div className="hidden w-64 bg-sidebar lg:block" />
        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
          <Skeleton className="h-10 w-48 sm:w-72" />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-80" />
        </div>
      </div>
    )
  }

  const groups = navFor(user.role)
  const years = [
    ...new Set([
      2024,
      2025,
      2026,
      2027,
      year,
      ...periods.filter((p) => p.type === 'tahunan').map((p) => p.year),
      ...risks.map((r) => r.year),
      ...reports.map((r) => r.year),
      ...contexts.map((c) => c.year),
    ]),
  ].sort((a, b) => b - a)
  const activePeriod = periods.find((p) => p.type === 'tahunan' && p.year === year)

  const sidebarInner = (isCollapsed: boolean, onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center border-b border-sidebar-border px-4', isCollapsed && 'justify-center px-2')}>
        <Link href={homeFor(user.role)} onClick={onNavigate} aria-label="SIMARI THB – Beranda">
          <BrandLockup collapsed={isCollapsed} />
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <SidebarNav groups={groups} collapsed={isCollapsed} onNavigate={onNavigate} />
      </div>
      <div className="border-t border-sidebar-border p-3">
        {!isCollapsed && <p className="px-1 pb-2 text-[10px] leading-relaxed text-sidebar-foreground/60">Perumda Air Minum Tirta Hita Buleleng</p>}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs text-sidebar-foreground hover:bg-sidebar-accent lg:flex"
          aria-label={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
        >
          {isCollapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Ciutkan</>}
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen">
      <aside className={cn('no-print sticky top-0 hidden h-screen shrink-0 bg-sidebar transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>
        {sidebarInner(collapsed)}
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 border-0 bg-sidebar p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          {sidebarInner(false, () => setMobileOpen(false))}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card/95 px-3 backdrop-blur-md sm:gap-3 sm:px-5 md:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
            <Menu className="size-5" />
          </Button>
          <Link href={homeFor(user.role)} className="flex items-center gap-2 md:hidden" aria-label="SIMARI THB – Beranda">
            <BrandMark tone="light" className="size-8" />
            <span className="hidden text-sm font-bold tracking-tight text-navy sm:inline">
              SIMARI <span className="text-brand">THB</span>
            </span>
          </Link>
          <Breadcrumbs groups={groups} />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
              <SimpleSelect
                size="sm"
                ariaLabel="Filter tahun periode"
                className="w-[128px] sm:w-[190px]"
                value={String(year)}
                onChange={(v) => setYear(Number(v))}
                options={years.map((y) => ({ value: String(y), label: `Periode ${y}${periods.find((p) => p.type === 'tahunan' && p.year === y)?.status === 'aktif' ? ' (Aktif)' : ''}` }))}
              />
            </div>
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger render={<button type="button" className="flex items-center gap-2 rounded-lg p-1 transition-colors hover:bg-accent active:scale-95 md:pr-2" aria-label="Menu pengguna" />}>
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-gradient text-xs font-semibold text-primary-foreground shadow-xs">
                  {user.name.split(' ').slice(0, 2).map((s) => s[0]).join('')}
                </span>
                <span className="hidden flex-col text-left leading-tight md:flex">
                  <span className="max-w-[160px] truncate text-xs font-semibold text-foreground">{user.name}</span>
                  <span className="max-w-[180px] truncate text-[10px] text-muted-foreground">{user.position || (user.role === 'superadmin' ? 'Super Admin' : 'User Divisi')}</span>
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex flex-col">
                    <span className="text-xs font-semibold text-foreground">{user.name}</span>
                    <span className="text-[11px] font-normal text-muted-foreground">{user.position}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/profil')}><UserCircle /> Profil Pengguna</DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/notifikasi')}><Bell /> Notifikasi</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={async () => { await logout(); router.push('/login') }}><LogOut /> Keluar</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        {activePeriod?.status === 'ditutup' && (
          <div className="no-print border-b bg-pale px-4 py-2 text-xs text-navy-2 sm:px-6">
            Anda melihat periode {year} yang telah ditutup. Data bersifat historis dan hanya dapat dibaca.
          </div>
        )}
        <main className="flex-1 px-3 py-4 pb-24 sm:px-5 sm:py-6 lg:px-8 lg:pb-8">
          <div key={pathname} className="animate-page-enter">
            {children}
          </div>
        </main>
      </div>

      <MobileBottomNav role={user.role} pathname={pathname} onOpenMenu={() => setMobileOpen(true)} />
    </div>
  )
}

function MobileBottomNav({
  role,
  pathname,
  onOpenMenu,
}: {
  role: 'user' | 'superadmin'
  pathname: string
  onOpenMenu: () => void
}) {
  const quickItems =
    role === 'superadmin'
      ? [
          { label: 'Beranda', href: '/admin/dashboard', icon: LayoutDashboard },
          { label: 'Periksa', href: '/admin/pemeriksaan', icon: ClipboardCheck },
          { label: 'Konsolidasi', href: '/admin/konsolidasi', icon: GitMerge },
          { label: 'Pantau', href: '/admin/monitoring', icon: Activity },
        ]
      : [
          { label: 'Beranda', href: '/unit/dashboard', icon: LayoutDashboard },
          { label: 'Register', href: '/unit/risk-register', icon: ListChecks },
          { label: 'Evaluasi', href: '/unit/evaluasi', icon: Scale },
          { label: 'Pantau', href: '/unit/monitoring', icon: Activity },
        ]

  return (
    <nav
      aria-label="Navigasi cepat mobile"
      className="no-print fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t bg-card/95 px-1 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(16,45,80,0.08)] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {quickItems.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + '/')
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition-all duration-200 active:scale-95',
              active ? 'text-brand font-semibold' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-11 items-center justify-center rounded-full transition-all duration-200',
                active && 'bg-pale text-brand shadow-2xs',
              )}
            >
              <item.icon className={cn('size-4 transition-transform duration-200', active && 'scale-110')} aria-hidden />
            </span>
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium text-muted-foreground transition-all duration-200 hover:text-foreground active:scale-95"
      >
        <span className="flex h-7 w-11 items-center justify-center rounded-full">
          <Menu className="size-4" aria-hidden />
        </span>
        <span>Menu</span>
      </button>
    </nav>
  )
}
