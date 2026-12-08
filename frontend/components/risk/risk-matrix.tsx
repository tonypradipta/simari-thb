'use client'

import { IMPACT_LABELS, LIKELIHOOD_SCALE, RISK_MATRIX, classifyScore, levelStyle } from '@/lib/risk-engine'
import { cn } from '@/lib/utils'

export function RiskMatrix({
  counts,
  selected,
  onSelect,
  highlight,
  compact,
}: {
  counts?: Record<string, number>
  selected?: string | null
  onSelect?: (key: string | null) => void
  highlight?: { likelihood: number; impact: number } | null
  compact?: boolean
}) {
  const rows = [5, 4, 3, 2, 1]
  const cols = [1, 2, 3, 4, 5]
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5 sm:gap-2">
        <div className="flex w-4 shrink-0 items-center justify-center sm:w-5">
          <span className="-rotate-90 whitespace-nowrap text-[9px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[10px]">Kemungkinan</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {rows.map((l) => (
            <div key={l} className="flex gap-1">
              <div className={cn('flex shrink-0 flex-col justify-center pr-1 text-right', compact ? 'w-6' : 'w-8 sm:w-24')}>
                <span className="text-xs font-semibold text-foreground">{l}</span>
                {!compact && <span className="hidden truncate text-[10px] text-muted-foreground sm:block">{LIKELIHOOD_SCALE[l - 1].label}</span>}
              </div>
              {cols.map((i) => {
                const score = RISK_MATRIX[l][i]
                const key = `${l}-${i}`
                const count = counts?.[key] ?? 0
                const isSel = selected === key
                const isHi = highlight?.likelihood === l && highlight?.impact === i
                const interactive = !!onSelect
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!interactive}
                    onClick={() => onSelect?.(isSel ? null : key)}
                    aria-label={`Kemungkinan ${l}, Dampak ${i}, skor ${score}, ${classifyScore(score)}${counts ? `, ${count} risiko` : ''}`}
                    aria-pressed={interactive ? isSel : undefined}
                    className={cn(
                      'relative flex flex-1 flex-col items-center justify-center rounded-md transition-all duration-200',
                      compact ? 'h-9' : 'h-11 sm:h-14',
                      levelStyle(classifyScore(score)),
                      interactive && 'cursor-pointer hover:scale-[1.03] hover:brightness-110 active:scale-95',
                      counts && count === 0 && !isHi && 'opacity-45',
                      (isSel || isHi) && 'z-10 ring-[3px] ring-navy ring-offset-2 ring-offset-card',
                    )}
                  >
                    <span className={cn('font-semibold tabular-nums', compact ? 'text-[11px]' : 'text-[10px] opacity-80')}>{score}</span>
                    {counts && !compact && <span className="text-sm font-bold leading-none tabular-nums sm:text-base">{count}</span>}
                    {counts && compact && count > 0 && (
                      <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-navy text-[9px] font-bold text-primary-foreground">{count}</span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
          <div className="flex gap-1">
            <div className={cn('shrink-0', compact ? 'w-6' : 'w-8 sm:w-24')} />
            {cols.map((i) => (
              <div key={i} className="flex flex-1 flex-col items-center text-center">
                <span className="text-xs font-semibold text-foreground">{i}</span>
                {!compact && <span className="hidden text-[10px] leading-tight text-muted-foreground sm:block">{IMPACT_LABELS[i - 1]}</span>}
              </div>
            ))}
          </div>
          <p className="text-center text-[9px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[10px]">Dampak</p>
        </div>
      </div>
    </div>
  )
}

export function LevelLegend() {
  const items = [
    ['Sangat Tinggi', '20–25'],
    ['Tinggi', '16–19'],
    ['Sedang', '12–15'],
    ['Rendah', '5–11'],
    ['Sangat Rendah', '1–4'],
  ] as const
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map(([l, r]) => (
        <li key={l} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className={cn('size-2.5 rounded-sm', levelStyle(l))} aria-hidden />
          <span className="font-medium text-foreground">{l}</span> {r}
        </li>
      ))}
    </ul>
  )
}
