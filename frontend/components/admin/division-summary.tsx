'use client'

import { useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/shared/page-header'
import { cn } from '@/lib/utils'

const COLLAPSED_ROWS = 5

export interface DivisionSummaryRow {
  orgId: string
  name: string
  /** Terisi bila divisi belum punya data sama sekali, misalnya "Belum mengisi". */
  empty?: string
  /** Urut sesuai `columns`. */
  values: number[]
  late: number
  incomplete: number
}

export interface DivisionSummaryColumn {
  label: string
  /** Warna angka bila lebih dari nol. */
  tone?: 'warn' | 'danger'
}

/** Ringkasan per divisi untuk Super Admin; yang paling perlu perhatian tampil lebih dulu. */
export function DivisionSummary({ columns, rows, selected, onSelect, targetId }: {
  columns: DivisionSummaryColumn[]
  rows: DivisionSummaryRow[]
  /** Id divisi yang sedang disaring, atau 'all'. */
  selected: string
  onSelect: (orgId: string) => void
  /** Id elemen daftar yang dituju setelah divisi dipilih. */
  targetId: string
}) {
  const [expanded, setExpanded] = useState(false)
  const sorted = [...rows].sort(
    (a, b) =>
      Number(!!b.empty) - Number(!!a.empty) || b.late - a.late || b.incomplete - a.incomplete || a.name.localeCompare(b.name, 'id'),
  )
  const emptyCount = rows.filter((r) => r.empty).length
  // Divisi yang sedang dipilih tidak boleh tersembunyi saat tabel diringkas.
  const visible = expanded ? sorted : sorted.filter((r, i) => i < COLLAPSED_ROWS || r.orgId === selected)

  const pick = (orgId: string) => {
    if (orgId === selected) return onSelect('all')
    onSelect(orgId)
    document.getElementById(targetId)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  return (
    <Panel
      title="Ringkasan per Divisi"
      description={`Klik divisi untuk melihat datanya${emptyCount > 0 ? ` · ${emptyCount} divisi belum mengisi` : ''}`}
      actions={
        selected !== 'all' ? (
          <Button size="sm" variant="outline" onClick={() => onSelect('all')}><X /> Tampilkan semua divisi</Button>
        ) : undefined
      }
      bodyClassName="p-0 sm:p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 font-medium sm:px-5">Divisi</th>
              {columns.map((c) => (
                <th key={c.label} scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-medium last:pr-5">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {visible.map((row) => (
              <tr
                key={row.orgId}
                onClick={() => pick(row.orgId)}
                className={cn('cursor-pointer transition-colors hover:bg-pale/70', selected === row.orgId && 'bg-pale')}
              >
                <td className="px-4 py-2.5 sm:px-5">
                  <button
                    type="button"
                    aria-pressed={selected === row.orgId}
                    onClick={(e) => {
                      e.stopPropagation()
                      pick(row.orgId)
                    }}
                    className="rounded text-left text-[13px] font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {row.name}
                  </button>
                </td>
                {row.empty ? (
                  <td colSpan={columns.length} className="px-3 py-2.5 pr-5 text-right font-medium text-risk-t">{row.empty}</td>
                ) : (
                  row.values.map((value, i) => (
                    <td
                      key={columns[i].label}
                      className={cn(
                        'px-3 py-2.5 text-right tabular-nums last:pr-5',
                        value === 0
                          ? 'text-muted-foreground'
                          : columns[i].tone === 'danger'
                            ? 'font-semibold text-risk-st'
                            : columns[i].tone === 'warn'
                              ? 'font-semibold text-risk-t'
                              : 'text-foreground',
                      )}
                    >
                      {value}
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > COLLAPSED_ROWS && (
        <div className="border-t px-3 py-2">
          <Button variant="ghost" size="sm" className="text-brand" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
            <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
            {expanded ? 'Ringkas' : `Lihat semua ${sorted.length} divisi`}
          </Button>
        </div>
      )}
    </Panel>
  )
}
