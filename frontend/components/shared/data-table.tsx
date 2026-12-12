'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  sortValue?: (row: T) => string | number
  className?: string
  headClassName?: string
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  pageSize = 10,
  onRowClick,
  emptyTitle = 'Belum ada data',
  emptyDescription,
  rowClassName,
}: {
  columns: Column<T>[]
  rows: T[]
  pageSize?: number
  onRowClick?: (row: T) => void
  emptyTitle?: string
  emptyDescription?: string
  rowClassName?: (row: T) => string
}) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  const [page, setPage] = useState(0)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    if (!col?.sortValue) return rows
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      const cmp = va < vb ? -1 : va > vb ? 1 : 0
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [rows, sort, columns])

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, pages - 1)
  const visible = sorted.slice(current * pageSize, current * pageSize + pageSize)

  return (
    <div className="flex flex-col">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/60">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground', c.headClassName)}>
                  {c.sortValue ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }))}
                    >
                      {c.header}
                      {sort?.key === c.key ? sort.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-50" />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <Inbox className="size-6 text-subtle" aria-hidden />
                    <p className="text-sm font-medium text-foreground">{emptyTitle}</p>
                    {emptyDescription && <p className="max-w-sm text-xs text-muted-foreground">{emptyDescription}</p>}
                  </div>
                </td>
              </tr>
            )}
            {visible.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn('border-b align-top transition-colors last:border-0', onRowClick && 'cursor-pointer hover:bg-pale/70', rowClassName?.(row))}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 text-[13px] text-foreground', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="divide-y md:hidden animate-stagger">
        {visible.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <Inbox className="size-6 text-subtle" aria-hidden />
            <p className="text-sm font-medium text-foreground">{emptyTitle}</p>
            {emptyDescription && <p className="max-w-sm text-xs text-muted-foreground">{emptyDescription}</p>}
          </div>
        )}
        {visible.map((row) => (
          <div
            key={row.id}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={cn(
              'flex flex-col gap-2.5 p-4 transition-colors',
              onRowClick && 'cursor-pointer active:bg-pale/70',
              rowClassName?.(row),
            )}
          >
            {columns.map((c, idx) => {
              const isFirst = idx === 0
              const isActionOnly = !c.header && idx === columns.length - 1
              return (
                <div
                  key={c.key}
                  className={cn(
                    'flex flex-col gap-0.5 text-[13px]',
                    isFirst && 'pb-1',
                    isActionOnly && 'flex-row flex-wrap items-center justify-end gap-2 border-t pt-2',
                  )}
                >
                  {c.header && (
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {c.header}
                    </span>
                  )}
                  <div className="min-w-0 break-words text-foreground">{c.cell(row)}</div>
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {sorted.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            Menampilkan {current * pageSize + 1}–{Math.min(sorted.length, (current + 1) * pageSize)} dari {sorted.length}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Halaman sebelumnya"><ChevronLeft /></Button>
            <span className="px-2 tabular-nums">{current + 1} / {pages}</span>
            <Button variant="ghost" size="icon-sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} aria-label="Halaman berikutnya"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  )
}
