'use client'

import { ChevronRight } from 'lucide-react'
import { useCriteria } from '@/hooks/use-criteria'
import { IMPACT_LABELS } from '@/lib/risk-engine'
import type { RiskCategory } from '@/lib/types'

/** Acuan skor 1–5 yang bisa dibuka responden saat menilai. */
export function CriteriaReference({ category }: { category: RiskCategory }) {
  const { likelihood, impact } = useCriteria()
  return (
    <details className="group rounded-xl border bg-card px-4 py-3 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-brand [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden /> Lihat arti skor kemungkinan dan dampak
      </summary>
      <div className="grid gap-5 pt-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-foreground">Kemungkinan</p>
          <ol className="flex flex-col gap-1.5">
            {likelihood.map((l) => (
              <li key={l.score} className="text-muted-foreground">
                <strong className="text-foreground">{l.score} – {l.label}:</strong> {l.freq} ({l.pct})
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-foreground">Dampak ({category})</p>
          <ol className="flex flex-col gap-1.5">
            {(impact[category] ?? []).map((desc, i) => (
              <li key={i} className="text-muted-foreground">
                <strong className="text-foreground">{i + 1} – {IMPACT_LABELS[i]}:</strong> {desc}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  )
}
