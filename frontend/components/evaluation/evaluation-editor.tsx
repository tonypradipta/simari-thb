'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowRight, Check, ChevronRight, Loader2, Save, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { InfoRow, Panel } from '@/components/shared/page-header'
import { RiskLevelBadge } from '@/components/shared/badges'
import { RtpManager } from '@/components/evaluation/rtp-manager'
import { APPETITE_RULES, isFraud } from '@/lib/risk-engine'
import { useOrgName, useStore } from '@/lib/store'
import { formatDate, today } from '@/lib/format'
import type { Assessment, Evaluation, Risk, Rtp } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useRiskEditable } from '@/hooks/use-risk-editable'

type Decision = Evaluation['decision']

const DECISION_OPTIONS: { value: Decision; title: string; hint: string }[] = [
  { value: 'Diterima (Dipantau)', title: 'Terima dan pantau', hint: 'Tidak perlu rencana pengendalian baru, risiko tetap dipantau.' },
  { value: 'Perlu Perlakuan', title: 'Beri perlakuan', hint: 'Susun rencana pengendalian untuk menurunkan risiko.' },
]

function Step({ number, title, hint, done, children, innerRef }: {
  number: number
  title: string
  hint: string
  done: boolean
  children: ReactNode
  innerRef?: React.Ref<HTMLElement>
}) {
  return (
    <section ref={innerRef} className="flex scroll-mt-24 gap-3 border-b px-4 py-5 last:border-0 sm:gap-4 sm:px-5">
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
          done ? 'bg-risk-r text-white' : 'bg-accent text-brand',
        )}
      >
        {done ? <Check className="size-4" aria-label="Selesai" /> : number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold leading-7 text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {children}
      </div>
    </section>
  )
}

function Score({ label, value }: { label: string; value: Assessment | null }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {value ? (
        <>
          <span className="flex items-center gap-2">
            <span className="font-heading text-2xl font-bold tabular-nums">{value.score}</span>
            <RiskLevelBadge level={value.level} />
          </span>
          <span className="text-[11px] text-muted-foreground">
            Kemungkinan {value.likelihood} × Dampak {value.impact}
          </span>
        </>
      ) : (
        <span className="text-sm text-muted-foreground">Belum dinilai</span>
      )}
    </div>
  )
}

export function EvaluationEditor({ risk, focusTreated = false, openPlanForm = false, onNext }: {
  risk: Risk
  /** Gulir ke langkah 3, misalnya setelah kembali dari Penilaian FGD. */
  focusTreated?: boolean
  /** Langsung membuka form rencana bila risiko belum punya rencana. */
  openPlanForm?: boolean
  onNext?: () => void
}) {
  const { rtps, settings, saveEvaluation } = useStore()
  const orgName = useOrgName()
  const editable = useRiskEditable(risk)
  const basis = risk.residual ?? risk.inherent
  const rule = basis ? APPETITE_RULES[basis.level] : null
  const fraud = isFraud(risk.category, risk.fraudIndicator)
  const mustTreat = !!rule?.requiresTreatment || fraud
  const activeRtps = rtps.filter((t) => t.riskId === risk.id && t.status !== 'Dibatalkan')

  const [choice, setChoice] = useState<Decision | null>(
    risk.evaluation?.decision ?? (activeRtps.length > 0 ? 'Perlu Perlakuan' : null),
  )
  const [saving, setSaving] = useState(false)
  const treatedRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (focusTreated) treatedRef.current?.scrollIntoView({ block: 'center' })
  }, [focusTreated])

  if (!basis || !rule) {
    return (
      <Panel title="Evaluasi Risiko">
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">Risiko ini belum dinilai. Isi penilaian inheren dan residual lebih dulu.</p>
          {editable && (
            <Button variant="action" render={<Link href={`/unit/analisis?risk=${risk.id}`} />}>
              Buka Analisis Risiko <ArrowRight />
            </Button>
          )}
        </div>
      </Panel>
    )
  }

  // Risiko Sedang ke atas dan risiko fraud selalu wajib diberi perlakuan.
  const decision: Decision | null = mustTreat ? 'Perlu Perlakuan' : choice
  const treat = decision === 'Perlu Perlakuan'
  const decisionSaved = !!decision && risk.evaluation?.decision === decision
  const why = fraud
    ? 'Risiko fraud tidak boleh diterima (zero tolerance), jadi wajib memiliki rencana pengendalian.'
    : mustTreat
      ? `Tingkat ${basis.level} melebihi selera risiko.${rule.requiresEscalation ? ' Risiko ini juga perlu dieskalasi ke Manajemen Atas.' : ''}`
      : `Tingkat ${basis.level} masih dalam selera risiko. Pilih cara menanganinya.`

  const persist = async (next: Decision, plan?: Rtp) => {
    setSaving(true)
    try {
      await saveEvaluation(risk.id, {
        appetite: rule.appetite,
        tolerance: risk.evaluation?.tolerance ?? '',
        priority: risk.evaluation?.priority ?? 1,
        decision: next,
        escalation: rule.requiresEscalation ? 'Eskalasi ke Manajemen Atas' : (risk.evaluation?.escalation ?? 'Dikelola Pemilik Risiko'),
        reason:
          next === 'Perlu Perlakuan'
            ? plan
              ? `${plan.strategy}: ${plan.description}`
              : why
            : 'Risiko diterima dan dipantau sesuai selera risiko',
        responsible: plan?.pic || risk.evaluation?.responsible || risk.owner,
        notes: risk.evaluation?.notes ?? '',
        date: today(),
      })
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan evaluasi')
      return false
    } finally {
      setSaving(false)
    }
  }

  const saveDecision = async () => {
    if (!decision) return
    if (await persist(decision, activeRtps[0])) toast.success('Keputusan evaluasi disimpan')
  }

  // Menyimpan rencana sekaligus mencatat keputusan, jadi pengguna tidak perlu menyimpan dua kali.
  const onPlanSaved = async (saved: Rtp) => {
    setChoice('Perlu Perlakuan')
    const first = activeRtps[0]
    await persist('Perlu Perlakuan', first && first.id !== saved.id ? first : saved)
  }

  const showTreated = settings.treatedAssessmentEnabled || !!risk.treated
  const planDone = treat ? activeRtps.length > 0 : decisionSaved

  return (
    <Panel bodyClassName="p-0 sm:p-0">
      <details className="group border-b px-4 py-3 text-xs sm:px-5">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-brand [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden /> Lihat detail risiko
        </summary>
        <div className="grid gap-4 pt-4 md:grid-cols-2">
          <InfoRow label="Sasaran">{risk.objective}</InfoRow>
          <InfoRow label="Proses Bisnis">{risk.businessProcess}</InfoRow>
          <InfoRow label="Penyebab">
            {risk.cause || risk.rca?.rootCause || '-'} ({risk.causeType === 'UC' ? 'tidak dapat dikendalikan' : 'dapat dikendalikan'})
          </InfoRow>
          <InfoRow label="Dampak">{risk.impactDesc}</InfoRow>
          <InfoRow label="Divisi">{orgName(risk.orgId)}</InfoRow>
          <InfoRow label="Selera Risiko">{rule.appetite}</InfoRow>
        </div>
      </details>

      <Step number={1} title="Keputusan" hint="Apakah risiko ini perlu ditangani?" done={decisionSaved}>
        <div className="flex flex-col gap-4 rounded-lg bg-muted/50 p-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="shrink-0">
            <Score label={risk.residual ? 'Skor residual' : 'Skor inheren (residual belum ada)'} value={basis} />
          </div>
          <div className="flex flex-col gap-1 sm:border-l sm:pl-6">
            {mustTreat && <span className="text-sm font-semibold text-foreground">Perlu Perlakuan</span>}
            <span className="flex gap-1.5 text-xs leading-relaxed text-foreground">
              {fraud && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-st" aria-hidden />}
              {why}
            </span>
          </div>
        </div>

        {!mustTreat && (
          <div role="radiogroup" aria-label="Keputusan evaluasi" className="grid gap-3 sm:grid-cols-2">
            {DECISION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={decision === opt.value}
                disabled={!editable || saving}
                onClick={() => setChoice(opt.value)}
                className={cn(
                  'flex flex-col gap-1 rounded-lg border p-3.5 text-left transition-colors disabled:cursor-not-allowed',
                  decision === opt.value ? 'border-brand bg-pale ring-1 ring-brand' : 'hover:bg-muted/60',
                )}
              >
                <span className="text-sm font-semibold text-foreground">{opt.title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{opt.hint}</span>
              </button>
            ))}
          </div>
        )}

        {editable && decision && !decisionSaved && (
          <Button className="w-fit bg-brand-gradient" disabled={saving} onClick={saveDecision}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Keputusan
          </Button>
        )}
      </Step>

      <Step
        number={2}
        title="Rencana pengendalian"
        hint={treat ? 'Apa yang dilakukan, kapan, dan siapa penanggung jawabnya? Rencana ini tampil di Monitoring.' : 'Hanya diisi bila risiko diberi perlakuan.'}
        done={planDone}
      >
        {treat || activeRtps.length > 0 ? (
          <>
            {!treat && (
              <p className="text-xs text-muted-foreground">Rencana yang sudah ada tetap tersimpan dan tetap dipantau.</p>
            )}
            <RtpManager risk={risk} embedded autoOpen={openPlanForm} onSaved={onPlanSaved} />
          </>
        ) : (
          <p className="rounded-lg border border-dashed px-4 py-4 text-xs text-muted-foreground">
            {decision ? 'Risiko diterima, jadi tidak perlu rencana pengendalian.' : 'Tentukan keputusan pada langkah 1 lebih dulu.'}
          </p>
        )}
      </Step>

      {showTreated && (
        <Step
          number={3}
          title="Perkiraan setelah pengendalian"
          hint={
            treat
              ? 'Berapa skor risiko bila rencana di atas sudah berjalan? Dinilai bersama melalui FGD (Treated Risk).'
              : 'Tidak wajib untuk risiko yang diterima.'
          }
          done={!!risk.treated}
          innerRef={treatedRef}
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-lg bg-muted/50 p-4">
            <Score label="Sekarang" value={basis} />
            <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <Score label="Setelah pengendalian" value={risk.treated} />
            {editable && (
              <Button
                variant={risk.treated ? 'outline' : 'action'}
                className="sm:ml-auto"
                render={<Link href={`/unit/analisis/fgd?risk=${risk.id}&stage=perlakuan&from=evaluasi`} />}
              >
                <Users /> {risk.treated ? 'Ubah Penilaian FGD' : 'Penilaian FGD'}
              </Button>
            )}
          </div>
          {risk.treated && <p className="text-[11px] text-muted-foreground">Dinilai {formatDate(risk.treated.date)}</p>}
        </Step>
      )}

      {onNext && (
        <div className="flex justify-end px-4 py-4 sm:px-5">
          <Button variant={decisionSaved && planDone ? 'default' : 'outline'} onClick={onNext}>
            Risiko berikutnya <ArrowRight />
          </Button>
        </div>
      )}
    </Panel>
  )
}
