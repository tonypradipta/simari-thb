'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { RiskLevelBadge } from '@/components/shared/badges'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Risk } from '@/lib/types'

export function ModuleWorkspace({
  title,
  description,
  status,
  hideHeader = false,
  children,
}: {
  title: string
  description: string
  status: (r: Risk) => { done: boolean; label: string }
  hideHeader?: boolean
  children: (risk: Risk) => ReactNode
}) {
  const { risks, year, scopeOrgIds, ready } = useStore()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const list = useMemo(() => risks.filter((r) => scopeOrgIds.includes(r.orgId) && r.year === year && r.status !== 'arsip'), [risks, scopeOrgIds, year])
  const selectedId = params.get('risk') ?? list[0]?.id
  const selected = list.find((r) => r.id === selectedId) ?? list[0]
  const done = list.filter((r) => status(r).done).length

  if (!ready) return null

  return (
    <div className="flex flex-col gap-6">
      {!hideHeader && <PageHeader title={title} description={description} />}
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="animate-card-enter flex max-h-60 flex-col overflow-hidden rounded-xl border bg-card lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)]" aria-label="Daftar risiko">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-semibold"><Search className="size-3.5 text-muted-foreground" aria-hidden /> Pilih risiko</span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{done}/{list.length} selesai</span>
          </div>
          <ul className="flex-1 divide-y overflow-y-auto">
            {list.length === 0 && <li className="px-4 py-8 text-center text-xs text-muted-foreground">Belum ada risiko pada periode ini.</li>}
            {list.map((r) => {
              const s = status(r)
              const active = r.id === selected?.id
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={active}
                    onClick={() => {
                      const sp = new URLSearchParams(params.toString())
                      sp.set('risk', r.id)
                      router.replace(`${pathname}?${sp.toString()}`, { scroll: false })
                    }}
                    className={cn('flex w-full flex-col gap-1 px-4 py-3 text-left transition-all duration-150 hover:bg-pale/70 active:scale-[0.99]', active && 'bg-pale shadow-[inset_3px_0_0_var(--brand)]')}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-brand">{r.number}</span>
                      <RiskLevelBadge level={(r.residual ?? r.inherent)?.level} />
                    </span>
                    <span className="line-clamp-2 text-xs font-medium leading-snug text-foreground">{r.event}</span>
                    <span className={cn('text-[10px] font-medium', s.done ? 'text-lvl-sr' : 'text-muted-foreground')}>{s.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>
        <div className="flex min-w-0 flex-col gap-4">
          {selected ? (
            <>
              <div className="animate-card-enter flex flex-col gap-0.5 rounded-xl border bg-card px-4 py-3 sm:px-5">
                <span className="font-mono text-[11px] font-semibold text-brand">{selected.number} · {selected.category}</span>
                <span className="text-sm font-semibold leading-snug">{selected.event}</span>
              </div>
              <div key={selected.id} className="animate-page-enter flex flex-col gap-4">{children(selected)}</div>
            </>
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground sm:p-10">Tambahkan risiko di Risk Register terlebih dahulu.</p>
          )}
        </div>
      </div>
    </div>
  )
}
