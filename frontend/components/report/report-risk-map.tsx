import { LevelLegend } from '@/components/risk-map/risk-matrix'
import { IMPACT_LABELS, LIKELIHOOD_SCALE, RISK_MATRIX, classifyScore, levelStyle } from '@/lib/risk-engine'
import { cn } from '@/lib/utils'
import { REPORT_MAP_STAGES, risksInCell, type ReportRiskRow } from './division-report-data'

const LIKELIHOODS = [5, 4, 3, 2, 1]
const IMPACTS = [1, 2, 3, 4, 5]

/** Peta risiko 5×5 untuk laporan cetak; tiap sel memuat nomor urut risiko sesuai tabel laporan. */
export function ReportRiskMap({ rows }: { rows: ReportRiskRow[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3">
        {REPORT_MAP_STAGES.map(({ key, label }) => (
          <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 break-inside-avoid">
            <p className="text-xs font-bold text-[#102d50]">{label}</p>
            <p className="mb-2 text-[10px] text-slate-600">
              {rows.filter((r) => r.risk[key]).length} dari {rows.length} risiko dinilai
            </p>
            <table className="w-full table-fixed border-separate border-spacing-0.5 text-center">
              <tbody>
                {LIKELIHOODS.map((l) => (
                  <tr key={l}>
                    <th scope="row" className="w-14 pr-1 text-right align-middle text-[9px] font-medium leading-tight text-slate-600">
                      <span className="block text-[11px] font-semibold text-slate-900">{l}</span>
                      {LIKELIHOOD_SCALE[l - 1].label}
                    </th>
                    {IMPACTS.map((i) => {
                      const score = RISK_MATRIX[l][i]
                      const numbers = risksInCell(rows, key, l, i)
                      return (
                        <td
                          key={i}
                          className={cn(
                            'h-11 rounded px-0.5 align-middle leading-tight',
                            levelStyle(classifyScore(score)),
                            numbers.length === 0 && 'opacity-45',
                          )}
                        >
                          <span className="block text-[9px] tabular-nums opacity-80">{score}</span>
                          <span className="block break-words text-[11px] font-bold tabular-nums">{numbers.join(', ')}</span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
                <tr>
                  <td />
                  {IMPACTS.map((i) => (
                    <th key={i} scope="col" className="align-top text-[8px] font-medium leading-tight text-slate-600">
                      <span className="block text-[11px] font-semibold text-slate-900">{i}</span>
                      {IMPACT_LABELS[i - 1]}
                    </th>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-slate-500">
              Kemungkinan (tegak) × Dampak (mendatar)
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LevelLegend />
        <p className="text-[10px] text-slate-600">Angka tebal pada sel = nomor urut risiko pada tabel laporan.</p>
      </div>
    </div>
  )
}
