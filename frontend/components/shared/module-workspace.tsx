'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { RiskLevelBadge } from '@/components/shared/badges'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Risk } from '@/lib/types'

/**
 * Label di daftar: tingkat saat ini (residual, atau inheren bila belum ada), sama dengan dasar penyaringan Evaluasi Risiko.
 * Target setelah rencana pengendalian (treated) hanya menjadi keterangan.
 */
function listLevel(r: Risk) {
  const level = (r.residual ?? r.inherent)?.level
  const target = r.treated?.level
  return { level, note: target && target !== level ? `target ${target}` : undefined }
}

export function ModuleWorkspace({
  title,
  description,
  status,
  include,
  hiddenNote,
  children,
}: {
  title: string
  description: string
  /** Saring risiko yang tampil di daftar; kosong berarti semua risiko periode ini. */
  include?: (r: Risk) => boolean
  /** Keterangan di bawah daftar bila ada risiko yang disembunyikan oleh `include`. */
  hiddenNote?: (count: number) => string
  status: (r: Risk) => { done: boolean; label: string }
  /** `goNext` membuka risiko berikutnya dan mendahulukan yang belum selesai; kosong bila hanya ada satu risiko. */
  children: (risk: Risk, goNext?: () => void) => ReactNode
}) {
  const { risks, year, scopeOrgIds, ready } = useStore()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const all = useMemo(() => risks.filter((r) => scopeOrgIds.includes(r.orgId) && r.year === year && r.status !== 'arsip'), [risks, scopeOrgIds, year])
  const list = useMemo(() => (include ? all.filter(include) : all), [all, include])
  const hiddenCount = all.length - list.length
  const selectedId = params.get('risk') ?? list[0]?.id
  const selected = list.find((r) => r.id === selectedId) ?? list[0]
  const done = list.filter((r) => status(r).done).length

  const select = (id: string) => {
    const sp = new URLSearchParams(params.toString())
    sp.set('risk', id)
    // Penanda form yang dibuka hanya berlaku untuk risiko asalnya.
    for (const key of ['tab', 'stage', 'form']) sp.delete(key)
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false })
  }
  const index = list.findIndex((r) => r.id === selected?.id)
  const others = [...list.slice(index + 1), ...list.slice(0, Math.max(index, 0))]
  const next = others.find((r) => !status(r).done) ?? others[0]
  const goNext = next
    ? () => {
        select(next.id)
        window.scrollTo({ top: 0 })
      }
    : undefined

  if (!ready) return null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="animate-card-enter flex max-h-60 flex-col overflow-hidden rounded-xl border bg-card lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)]" aria-label="Daftar risiko">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-semibold"><Search className="size-3.5 text-muted-foreground" aria-hidden /> Pilih risiko</span>
            <span className="text-[11px] tabular-nums text-muted-foreground">{done}/{list.length} selesai</span>
          </div>
          <ul className="flex-1 divide-y overflow-y-auto">
            {list.length === 0 && (
              <li className="px-4 py-8 text-center text-xs text-muted-foreground">
                {hiddenCount > 0 ? 'Tidak ada risiko yang perlu ditampilkan di sini.' : 'Belum ada risiko pada periode ini.'}
              </li>
            )}
            {list.map((r) => {
              const s = status(r)
              const shown = listLevel(r)
              const active = r.id === selected?.id
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={active}
                    onClick={() => select(r.id)}
                    className={cn('flex w-full flex-col gap-1 px-4 py-3 text-left transition-all duration-150 hover:bg-pale/70 active:scale-[0.99]', active && 'bg-pale shadow-[inset_3px_0_0_var(--brand)]')}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="tabular-nums text-[11px] font-semibold text-brand">{r.number}</span>
                      <RiskLevelBadge level={shown.level} />
                    </span>
                    <span className="line-clamp-2 text-xs font-medium leading-snug text-foreground">{r.event}</span>
                    <span className={cn('text-[11px] font-medium', s.done ? 'text-lvl-sr' : 'text-muted-foreground')}>
                      {s.label}
                      {shown.note && <span className="font-normal text-muted-foreground"> · {shown.note}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {hiddenCount > 0 && hiddenNote && (
            <p className="border-t px-4 py-2.5 text-[11px] leading-relaxed text-muted-foreground">{hiddenNote(hiddenCount)}</p>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-4">
          {selected ? (
            <>
              <div className="animate-card-enter flex flex-col gap-0.5 rounded-xl border bg-card px-4 py-3 sm:px-5">
                <span className="tabular-nums text-[11px] font-semibold text-brand">{selected.number} · {selected.category}</span>
                <span className="text-sm font-semibold leading-snug">{selected.event}</span>
              </div>
              <div key={selected.id} className="animate-page-enter flex flex-col gap-4">{children(selected, goNext)}</div>
            </>
          ) : (
            <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground sm:p-10">
              {hiddenCount > 0 ? 'Semua risiko periode ini sudah Rendah, jadi tidak perlu dievaluasi.' : 'Tambahkan risiko di Risk Register terlebih dahulu.'}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
