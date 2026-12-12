'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Save, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, Panel } from '@/components/shared/page-header'
import { RiskLevelBadge } from '@/components/shared/badges'
import { RiskMatrix } from '@/components/risk-map/risk-matrix'
import { useCriteria } from '@/hooks/use-criteria'
import { IMPACT_LABELS, LIKELIHOOD_SCALE, POLICY_VERSION, assess } from '@/lib/risk-engine'
import { useStore } from '@/lib/store'
import { today, formatDate } from '@/lib/format'
import type { AssessmentStage, Risk } from '@/lib/types'
import { useRiskEditable } from '@/hooks/use-risk-editable'

export function AssessmentEditor({ risk, stage }: { risk: Risk; stage: AssessmentStage }) {
  const { saveAssessment, user } = useStore()
  const editable = useRiskEditable(risk)
  const criteria = useCriteria()
  const current = stage === 'inheren' ? risk.inherent : stage === 'residual' ? risk.residual : risk.treated
  const [pick, setPick] = useState<{ likelihood: number; impact: number } | null>(current ? { likelihood: current.likelihood, impact: current.impact } : null)
  const [date, setDate] = useState(current?.date ?? today())
  const preview = pick ? assess(pick.likelihood, pick.impact) : null
  const residualBlocked = stage === 'residual' && !risk.inherent
  const label = stage === 'inheren' ? 'Penilaian Inheren' : stage === 'residual' ? 'Penilaian Residual' : 'Penilaian Setelah Perlakuan'
  const desc =
    stage === 'inheren'
      ? 'Tingkat risiko sebelum mempertimbangkan pengendalian yang ada'
      : stage === 'residual'
        ? 'Tingkat risiko setelah mempertimbangkan pengendalian yang ada'
        : 'Proyeksi tingkat risiko setelah RTP dilaksanakan'

  const save = async () => {
    if (!pick || !preview) return
    if (!date) return toast.error('Tanggal penilaian wajib diisi')
    try {
      await saveAssessment(risk.id, stage, { stage, ...pick, ...preview, date, method: 'langsung', policyVersion: POLICY_VERSION })
      toast.success(`${label} disimpan: skor ${preview.score} (${preview.level})`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penilaian')
    }
  }

  return (
    <Panel
      title={label}
      description={desc}
      actions={
        editable && !residualBlocked ? (
          <Button variant="action" size="sm" render={<Link href={`/unit/analisis/fgd?risk=${risk.id}&stage=${stage}`} />}>
            <Users /> Penilaian FGD
          </Button>
        ) : undefined
      }
    >
      {residualBlocked ? (
        <p className="text-xs text-muted-foreground">Lakukan penilaian inheren terlebih dahulu.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{editable ? 'Klik sel matriks untuk memilih kombinasi kemungkinan dan dampak.' : 'Posisi penilaian saat ini.'}</p>
            <RiskMatrix
              highlight={pick}
              onSelect={
                editable
                  ? (key) => {
                      if (!key) return
                      const [l, i] = key.split('-').map(Number)
                      setPick({ likelihood: l, impact: i })
                    }
                  : undefined
              }
              selected={pick ? `${pick.likelihood}-${pick.impact}` : null}
            />
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Hasil perhitungan sistem</span>
              {preview && pick ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="font-heading text-3xl font-bold tabular-nums text-foreground">{preview.score}</span>
                    <RiskLevelBadge level={preview.level} />
                  </div>
                  <dl className="flex flex-col gap-1.5 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Kemungkinan</dt><dd className="text-right font-medium">{pick.likelihood} – {LIKELIHOOD_SCALE[pick.likelihood - 1].label}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Dampak</dt><dd className="text-right font-medium">{pick.impact} – {IMPACT_LABELS[pick.impact - 1]}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Frekuensi</dt><dd className="text-right">{criteria.likelihood[pick.likelihood - 1].freq}</dd></div>
                  </dl>
                  <p className="border-t pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Kriteria dampak ({risk.category}): {criteria.impact[risk.category]?.[pick.impact - 1] ?? '-'}
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Belum dinilai.</p>
              )}
            </div>
            {current && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Tersimpan {formatDate(current.date)} · metode {current.method === 'fgd' ? 'FGD (modus)' : 'langsung'} · {current.policyVersion}
              </p>
            )}
            {editable && (
              <>
                <Field label="Tanggal penilaian" htmlFor={`d-${stage}`} required>
                  <Input id={`d-${stage}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Button onClick={save} disabled={!pick} className="bg-brand-gradient"><Save /> Simpan penilaian</Button>
                <p className="text-[11px] text-muted-foreground">Penilai: {user?.name}. Skor dihitung otomatis dari matriks resmi dan tidak dapat diubah manual.</p>
              </>
            )}
          </div>
        </div>
      )}
    </Panel>
  )
}
