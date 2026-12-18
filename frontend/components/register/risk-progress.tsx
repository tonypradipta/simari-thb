'use client'

import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { activeRtps } from '@/components/report/division-report-data'
import { isPhoto } from '@/lib/export/doc-photo'
import { isRtpStarted } from '@/lib/recap'
import { APPETITE_RULES, isFraud } from '@/lib/risk-engine'
import { useStore } from '@/lib/store'
import type { Attachment, MonitoringEntry, Risk, Rtp } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface RiskStage {
  label: string
  done: boolean
  /** Tindakan bila tahap ini belum selesai; `href` langsung membuka formnya. */
  action: string
  href: string
}

/** Tahapan satu risiko, berurutan. Syaratnya mengikuti checklist laporan divisi. */
export function riskStages(
  risk: Risk,
  data: { rtps: Rtp[]; monitoring: MonitoringEntry[]; attachments: Attachment[]; treatedEnabled: boolean },
): RiskStage[] {
  const basis = risk.residual ?? risk.inherent
  const mustTreat = isFraud(risk.category, risk.fraudIndicator) || (!!basis && APPETITE_RULES[basis.level].requiresTreatment)
  const plans = activeRtps(data.rtps).filter((t) => t.riskId === risk.id)
  const photos = data.attachments.filter((a) => a.riskId === risk.id && isPhoto(a))
  // RTP pertama yang jadwalnya sudah mulai tetapi belum punya catatan monitoring atau foto bukti.
  const pendingPlan = plans.find((t) => {
    if (!isRtpStarted(t)) return false
    const entries = data.monitoring.filter((m) => m.rtpId === t.id)
    const hasPhoto = photos.some((p) => p.rtpId === t.id || entries.some((m) => m.attachmentIds.includes(p.id)))
    return entries.length === 0 || !hasPhoto
  })
  const needsPlan = mustTreat && plans.length === 0
  const needsTreated = data.treatedEnabled && mustTreat && !risk.treated
  const evaluated = !!risk.evaluation && !needsPlan && !needsTreated

  return [
    {
      label: 'Identifikasi',
      done: risk.status !== 'draft' && !!risk.event.trim() && !!risk.impactDesc.trim(),
      action: 'Lengkapi Identifikasi',
      href: `/unit/risk-register/${risk.id}?ubah=1`,
    },
    { label: 'RCA', done: !!(risk.rca?.rootCause.trim() || risk.cause.trim()), action: 'Isi RCA', href: `/unit/rca?risk=${risk.id}` },
    {
      label: 'Penilaian',
      done: !!risk.inherent && !!risk.residual,
      action: risk.inherent ? 'Nilai Residual' : 'Nilai Inheren',
      href: `/unit/analisis?risk=${risk.id}&stage=${risk.inherent ? 'residual' : 'inheren'}`,
    },
    {
      label: 'Evaluasi',
      done: evaluated,
      action: needsPlan ? 'Susun Rencana' : !risk.evaluation ? 'Isi Evaluasi' : 'Nilai Treated',
      href: needsPlan
        ? `/unit/evaluasi?risk=${risk.id}&form=rencana`
        : !risk.evaluation
          ? `/unit/evaluasi?risk=${risk.id}`
          : `/unit/analisis/fgd?risk=${risk.id}&stage=perlakuan&from=evaluasi`,
    },
    { label: 'Monitoring', done: evaluated && !pendingPlan, action: 'Catat Monitoring', href: `/unit/monitoring${pendingPlan ? `?rtp=${pendingPlan.id}` : ''}` },
  ]
}

export function useRiskStages() {
  const { rtps, monitoring, attachments, settings } = useStore()
  return (risk: Risk) => riskStages(risk, { rtps, monitoring, attachments, treatedEnabled: settings.treatedAssessmentEnabled })
}

/** Deretan tahap dengan centang, plus satu tombol menuju tahap yang belum selesai. */
export function RiskProgress({ risk, stages, className, onIdentify }: {
  risk: Risk
  stages: RiskStage[]
  className?: string
  /** Di halaman detail, identifikasi dibuka langsung tanpa pindah halaman. */
  onIdentify?: () => void
}) {
  const { user, isLocked, isMonitoringLocked } = useStore()
  const next = stages.find((s) => !s.done)
  const locked = next?.label === 'Monitoring' ? isMonitoringLocked(risk.orgId, risk.year) : isLocked(risk.orgId, risk.year)
  const canAct = user?.role === 'user' && risk.status !== 'arsip' && !locked

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-label="Kemajuan risiko">
        {stages.map((s) => (
          <li
            key={s.label}
            className={cn(
              'flex items-center gap-1.5 text-xs',
              s.done ? 'text-foreground' : s === next ? 'font-semibold text-brand' : 'text-muted-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded-full border',
                s.done ? 'border-risk-r bg-risk-r text-white' : s === next ? 'border-brand' : 'border-border',
              )}
            >
              {s.done && <Check className="size-3" aria-hidden />}
            </span>
            {s.label}
            <span className="sr-only">{s.done ? '(selesai)' : '(belum)'}</span>
          </li>
        ))}
      </ol>
      {next ? (
        canAct &&
        (onIdentify && next.label === 'Identifikasi' ? (
          <Button size="sm" variant="action" onClick={onIdentify}>
            {next.action} <ArrowRight />
          </Button>
        ) : (
          <Button size="sm" variant="action" render={<Link href={next.href} />} onClick={(e) => e.stopPropagation()}>
            {next.action} <ArrowRight />
          </Button>
        ))
      ) : (
        <span className="text-xs font-medium text-risk-r">Lengkap</span>
      )}
    </div>
  )
}
