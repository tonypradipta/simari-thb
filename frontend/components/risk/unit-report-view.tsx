'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ClipboardCheck,
  Download,
  FileText,
  History,
  Loader2,
  Printer,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ReportStatusBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { InfoRow, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { downloadCsv } from '@/lib/export'
import { TODAY, formatDate, formatDateTime, formatMonthOnly, formatRtpMonths, isOverdue } from '@/lib/format'
import { LEVEL_ORDER, isFraud } from '@/lib/risk-engine'
import { useOrgName, useScopedRisks, useStore } from '@/lib/store'
import type { MonitoringEntry, ReportStatus, Risk, RiskContext, Rtp } from '@/lib/types'
import { cn } from '@/lib/utils'

const SUBMITTABLE: ReportStatus[] = ['Draft', 'Perlu Revisi']

export interface ChecklistEvaluationItem {
  label: string
  ok: boolean
  href: string
  reason?: string
}

function summarizeRiskNumbers(risks: Risk[]): string {
  if (risks.length === 0) return ''
  const shown = risks.slice(0, 3).map((r) => r.number).join(', ')
  return risks.length > 3 ? `${shown}, dan ${risks.length - 3} risiko lainnya` : shown
}

export function evaluateUnitChecklist({
  context,
  unitRisks,
  unitRtps,
  unitMonitoring,
  unitAttachmentsCount,
}: {
  context?: RiskContext
  unitRisks: Risk[]
  unitRtps: Rtp[]
  unitMonitoring: MonitoringEntry[]
  unitAttachmentsCount: number
}): ChecklistEvaluationItem[] {
  const fraudRisks = unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator))
  const fraudWithoutRtp = fraudRisks.filter((r) => !unitRtps.some((t) => t.riskId === r.id))
  const needsTreatmentRisks = unitRisks.filter((r) => {
    const lvl = (r.residual ?? r.inherent)?.level
    return (lvl && ['Sangat Tinggi', 'Tinggi', 'Sedang'].includes(lvl)) || isFraud(r.category, r.fraudIndicator)
  })

  const missingContextParts: string[] = []
  if (!context) {
    missingContextParts.push('Data konteks periode ini belum dibuat')
  } else {
    if (!context.owner.trim()) missingContextParts.push('Pemilik Risiko')
    if (!((context.strategicItems ?? []).some((i) => i.name.trim()) || !!context.strategicObjective.trim())) {
      missingContextParts.push('Sasaran Strategis')
    }
    if (!((context.businessProcessItems ?? []).some((i) => i.name.trim()) || !!context.businessProcess.trim())) {
      missingContextParts.push('Proses Bisnis')
    }
  }
  const contextHasData = missingContextParts.length === 0

  const missingEvent = unitRisks.filter((r) => !r.event.trim())
  const missingCause = unitRisks.filter((r) => !(r.cause.trim() || r.rca?.rootCause?.trim()))
  const missingImpact = unitRisks.filter((r) => !r.impactDesc.trim())
  const registerOk = unitRisks.length > 0 && missingEvent.length === 0 && missingCause.length === 0 && missingImpact.length === 0
  const registerReasonParts: string[] = []
  if (unitRisks.length === 0) registerReasonParts.push('Belum ada data risiko pada Risk Register')
  if (missingEvent.length > 0) registerReasonParts.push(`Pernyataan risiko kosong pada ${summarizeRiskNumbers(missingEvent)}`)
  if (missingCause.length > 0) registerReasonParts.push(`Sebab / akar penyebab RCA belum diisi pada ${summarizeRiskNumbers(missingCause)}`)
  if (missingImpact.length > 0) registerReasonParts.push(`Dampak belum diisi pada ${summarizeRiskNumbers(missingImpact)}`)

  const missingInherent = unitRisks.filter((r) => !r.inherent)
  const missingResidual = unitRisks.filter((r) => !r.residual)
  const analysisOk = unitRisks.length > 0 && missingInherent.length === 0 && missingResidual.length === 0
  const analysisReasonParts: string[] = []
  if (unitRisks.length === 0) analysisReasonParts.push('Belum ada data risiko untuk dinilai')
  if (missingInherent.length > 0) analysisReasonParts.push(`Penilaian Inheren belum diisi pada ${summarizeRiskNumbers(missingInherent)}`)
  if (missingResidual.length > 0) analysisReasonParts.push(`Penilaian Residual belum diisi pada ${summarizeRiskNumbers(missingResidual)}`)

  const missingEvaluation = unitRisks.filter((r) => !r.evaluation)
  const missingRtp = needsTreatmentRisks.filter((r) => !unitRtps.some((t) => t.riskId === r.id))
  const evaluationOk = unitRisks.length > 0 && missingEvaluation.length === 0 && missingRtp.length === 0
  const evaluationReasonParts: string[] = []
  if (unitRisks.length === 0) evaluationReasonParts.push('Belum ada data risiko untuk dievaluasi')
  if (missingEvaluation.length > 0) evaluationReasonParts.push(`Form Evaluasi Risiko belum diisi pada ${summarizeRiskNumbers(missingEvaluation)}`)
  if (missingRtp.length > 0) evaluationReasonParts.push(`RTP belum dibuat untuk risiko perlu perlakuan: ${summarizeRiskNumbers(missingRtp)}`)

  const missingTreated = needsTreatmentRisks.filter((r) => !r.treated)
  const treatedOk = unitRisks.length > 0 && missingTreated.length === 0
  const treatedReason =
    unitRisks.length === 0
      ? 'Belum ada data risiko'
      : missingTreated.length > 0
        ? `Penilaian Treated Risk (FGD Treated) belum diisi pada ${summarizeRiskNumbers(missingTreated)}`
        : undefined

  const monitoringOk = unitRtps.length === 0 || (unitMonitoring.length > 0 && unitAttachmentsCount > 0)
  const monitoringReasonParts: string[] = []
  if (unitRtps.length > 0 && unitMonitoring.length === 0) monitoringReasonParts.push('Belum ada catatan monitoring pelaksanaan RTP')
  if (unitRtps.length > 0 && unitAttachmentsCount === 0) monitoringReasonParts.push('Belum ada lampiran bukti pendukung monitoring yang diunggah')

  return [
    {
      label: 'Konteks Manajemen Risiko terisi (Identitas, Sasaran, Proses Bisnis, Pemangku Kepentingan, Selera Risiko)',
      ok: contextHasData,
      href: '/unit/konteks',
      reason: contextHasData
        ? undefined
        : context
          ? `Belum dilengkapi: ${missingContextParts.join(', ')}`
          : missingContextParts[0],
    },
    {
      label: 'Identifikasi Risk Register lengkap (Pernyataan, Sebab/RCA, Dampak, UC/C)',
      ok: registerOk,
      href: '/unit/risk-register',
      reason: registerOk ? undefined : registerReasonParts.join('; '),
    },
    {
      label: 'Penilaian risiko Inheren & Residual selesai',
      ok: analysisOk,
      href: '/unit/analisis',
      reason: analysisOk ? undefined : analysisReasonParts.join('; '),
    },
    {
      label: 'Evaluasi Risiko & Rencana Tindak Pengendalian (RTP) terisi',
      ok: evaluationOk,
      href: '/unit/evaluasi',
      reason: evaluationOk ? undefined : evaluationReasonParts.join('; '),
    },
    {
      label: 'Penilaian Treated Risk (FGD Treated) terisi',
      ok: treatedOk,
      href: '/unit/evaluasi?tab=fgd',
      reason: treatedOk ? undefined : treatedReason,
    },
    {
      label: 'Risiko fraud memiliki mitigasi RTP (zero tolerance)',
      ok: fraudWithoutRtp.length === 0,
      href: '/unit/evaluasi',
      reason:
        fraudWithoutRtp.length === 0
          ? undefined
          : `Risiko terindikasi fraud belum memiliki RTP mitigasi: ${summarizeRiskNumbers(fraudWithoutRtp)}`,
    },
    {
      label: 'Pemantauan pengendalian & bukti pendukung diperbarui',
      ok: monitoringOk,
      href: '/unit/monitoring',
      reason: monitoringOk ? undefined : monitoringReasonParts.join('; '),
    },
  ]
}

export function UnitReportView() {
  const {
    ready,
    user,
    year,
    periods,
    rtps,
    monitoring,
    attachments,
    contexts,
    reportFor,
    submitReport,
    logExport,
  } = useStore()
  const orgName = useOrgName()
  const unitRisks = useScopedRisks(false)

  const [tab, setTab] = useState<'overview' | 'template'>('overview')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const report = user ? reportFor(user.orgId, year) : undefined
  const status: ReportStatus = report?.status ?? 'Draft'
  const context = user ? contexts.find((c) => c.orgId === user.orgId && c.year === year) : undefined
  const annualPeriod = periods.find((p) => p.type === 'tahunan' && p.year === year)

  const unitRiskIds = useMemo(() => new Set(unitRisks.map((r) => r.id)), [unitRisks])
  const unitRtps = useMemo(() => rtps.filter((t) => unitRiskIds.has(t.riskId)), [rtps, unitRiskIds])
  const unitRtpIds = useMemo(() => new Set(unitRtps.map((t) => t.id)), [unitRtps])
  const unitMonitoring = useMemo(() => monitoring.filter((m) => unitRtpIds.has(m.rtpId)), [monitoring, unitRtpIds])
  const unitAttachments = useMemo(
    () => attachments.filter((a) => unitRiskIds.has(a.riskId)),
    [attachments, unitRiskIds],
  )

  const fraudRisks = useMemo(
    () => unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator)),
    [unitRisks],
  )
  const fraudWithoutRtp = useMemo(
    () => fraudRisks.filter((r) => !unitRtps.some((t) => t.riskId === r.id)),
    [fraudRisks, unitRtps],
  )

  const handledRisks = useMemo(
    () => unitRisks.filter((r) => unitRtps.some((t) => t.riskId === r.id) || r.evaluation?.decision === 'Perlu Perlakuan'),
    [unitRisks, unitRtps],
  )
  const occurredHandledCount = useMemo(
    () => handledRisks.filter((r) => (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0) > 0).length,
    [handledRisks],
  )
  const effectivenessPct =
    handledRisks.length > 0
      ? Math.round(((handledRisks.length - occurredHandledCount) / handledRisks.length) * 100)
      : 100
  const totalOccurrences = useMemo(
    () => unitRisks.reduce((acc, r) => acc + (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0), 0),
    [unitRisks],
  )

  const checklistEvaluation = useMemo(
    () =>
      evaluateUnitChecklist({
        context,
        unitRisks,
        unitRtps,
        unitMonitoring,
        unitAttachmentsCount: unitAttachments.length,
      }),
    [context, unitRisks, unitRtps, unitMonitoring, unitAttachments.length],
  )

  if (!ready || !user) return null

  const allChecklistPassed = checklistEvaluation.every((item) => item.ok)
  const canSubmit = SUBMITTABLE.includes(status) && unitRisks.length > 0 && fraudWithoutRtp.length === 0 && allChecklistPassed
  const byLevel = LEVEL_ORDER.map((lvl) => ({
    level: lvl,
    count: unitRisks.filter((r) => (r.residual ?? r.inherent)?.level === lvl).length,
  }))

  const sortedRisks = [...unitRisks].sort(
    (a, b) => ((b.residual ?? b.inherent)?.score ?? 0) - ((a.residual ?? a.inherent)?.score ?? 0),
  )

  const handleSubmit = async () => {
    setSubmitting(true)
    const res = await submitReport(user.orgId, year)
    setSubmitting(false)
    setConfirmOpen(false)
    if (!res.ok) {
      toast.error(res.message ?? 'Laporan belum dapat diajukan')
      return
    }
    toast.success(
      status === 'Perlu Revisi'
        ? 'Laporan divisi berhasil diajukan ulang ke Bagian Litbang'
        : 'Laporan divisi berhasil diajukan ke Bagian Litbang',
    )
  }

  const exportSummary = () => {
    downloadCsv(
      `laporan-divisi-${year}.csv`,
      [
        'No',
        'No. Risiko',
        'Sasaran/Proses Bisnis',
        'Unit/Bagian',
        'Kategori Risiko',
        'Pernyataan Risiko',
        'Sebab',
        'UC/C',
        'Dampak (Pihak Terkena)',
        'Skenario Fraud',
        'Inheren',
        'Residual',
        'RTP Perlakuan',
        'RTP Uraian',
        'Indikator Keluaran',
        'Jadwal (Bulan)',
        'Penanggung Jawab',
        'Treated Risk',
        'Realisasi Pengendalian',
        'Waktu Realisasi (Bulan)',
        'Kendala',
        'Kejadian S1',
        'Kejadian S2',
        'Total Kejadian',
      ],
      sortedRisks.map((r, idx) => {
        const primaryRtp = unitRtps.find((t) => t.riskId === r.id && t.status !== 'Dibatalkan') ?? unitRtps.find((t) => t.riskId === r.id)
        const latestMon = primaryRtp ? unitMonitoring.find((m) => m.rtpId === primaryRtp.id) : undefined
        const s1 = r.occurrence?.semester1 ?? 0
        const s2 = r.occurrence?.semester2 ?? 0
        return [
          idx + 1,
          r.number,
          r.businessProcess || r.objective,
          r.owner || orgName(r.orgId),
          r.category,
          r.event,
          r.cause,
          r.causeType,
          [r.impactDesc, r.stakeholders ? `Pihak terkena: ${r.stakeholders}` : ''].filter(Boolean).join(' · '),
          r.fraudScenario || '-',
          r.inherent ? `${r.inherent.score} (${r.inherent.level})` : '-',
          r.residual ? `${r.residual.score} (${r.residual.level})` : '-',
          primaryRtp?.strategy ?? '-',
          primaryRtp?.description ?? '-',
          primaryRtp?.outputIndicator ?? '-',
          primaryRtp ? formatRtpMonths(primaryRtp.target, primaryRtp.startDate, primaryRtp.endDate) : '-',
          primaryRtp?.pic ?? '-',
          r.treated ? `P${r.treated.likelihood}×D${r.treated.impact} = ${r.treated.score} (${r.treated.level})` : '-',
          latestMon?.actualResult ?? '-',
          latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-',
          latestMon?.obstacles ?? '-',
          s1,
          s2,
          s1 + s2,
        ]
      }),
    )
    logExport(`Laporan Divisi ${orgName(user.orgId)} ${year} (${unitRisks.length} risiko)`)
    toast.success('Laporan divisi lengkap diekspor ke CSV')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print">
        <PageHeader
          title="Laporan Divisi"
          description={`Pengajuan, status pemeriksaan, dan template cetak laporan lengkap ${orgName(user.orgId)} – Periode ${year}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={exportSummary}>
                <Download /> Ekspor CSV
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Cetak Laporan
              </Button>
              {canSubmit && (
                <Button
                  className="bg-brand-gradient"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(true)}
                >
                  {submitting ? <Loader2 className="animate-spin" /> : <Send />}
                  {status === 'Perlu Revisi' ? 'Ajukan Ulang Laporan' : 'Ajukan Laporan'}
                </Button>
              )}
            </div>
          }
        />
      </div>

      <div className="no-print flex flex-col gap-5">
        <div className="flex flex-col gap-3 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-sky">Status Pelaporan Periode {year}</span>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xl font-semibold">{status}</span>
              <ReportStatusBadge status={status} />
            </div>
            <p className="text-xs leading-relaxed text-primary-foreground/80">
              {report?.submittedAt
                ? `Terakhir diajukan pada ${formatDateTime(report.submittedAt)}`
                : 'Laporan belum diajukan. Lengkapi seluruh komponen risiko sebelum mengajukan.'}
              {annualPeriod?.deadline ? ` · Batas pengajuan: ${formatDate(annualPeriod.deadline)}` : ''}
            </p>
          </div>
        </div>

        {status === 'Perlu Revisi' && report?.revisionComments && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-risk-t/40 bg-risk-t/10 p-4 text-xs leading-relaxed text-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-t" aria-hidden />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-risk-t">Catatan Permintaan Revisi dari Pemeriksa</span>
              <span>{report.revisionComments}</span>
            </div>
          </div>
        )}

        {SUBMITTABLE.includes(status) && unitRisks.length === 0 && (
          <div role="note" className="flex items-start gap-3 rounded-xl border border-sky/40 bg-pale p-4 text-xs leading-relaxed text-navy-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Minimal terdapat satu risiko pada periode {year} sebelum Anda dapat mengajukan laporan divisi.{' '}
              <Link href="/unit/risk-register/baru" className="font-semibold text-brand underline">Tambah risiko sekarang</Link>.
            </span>
          </div>
        )}

        {fraudWithoutRtp.length > 0 && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-risk-st/35 bg-risk-st/8 p-4 text-xs leading-relaxed text-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-st" aria-hidden />
            <div className="flex flex-col gap-1">
              <span className="font-semibold text-risk-st">Pengajuan diblokir (Zero Tolerance Fraud)</span>
              <span>
                Risiko fraud {fraudWithoutRtp.map((r) => r.number).join(', ')} belum memiliki RTP mitigasi.{' '}
                <Link href="/unit/evaluasi" className="font-semibold text-brand underline">Lengkapi RTP</Link>.
              </span>
            </div>
          </div>
        )}

        <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatCard tone="brand" label="Total Risiko" value={unitRisks.length} icon={FileText} />
          <StatCard tone="st" label="Sangat Tinggi" value={byLevel[0].count} />
          <StatCard tone="t" label="Tinggi" value={byLevel[1].count} />
          <StatCard tone="s" label="Sedang" value={byLevel[2].count} />
          <StatCard label="Total RTP" value={unitRtps.length} icon={ClipboardCheck} />
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'overview' | 'template')} className="gap-4">
          <div className="no-scrollbar overflow-x-auto">
            <TabsList>
              <TabsTrigger value="overview">Ringkasan &amp; Pengajuan</TabsTrigger>
              <TabsTrigger value="template">Template Cetak Laporan Lengkap</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="overview" className="m-0 flex flex-col gap-5">
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Checklist Kesiapan Pelaporan"
                description="Evaluasi otomatis kelengkapan seluruh tahapan manajemen risiko divisi"
                bodyClassName="p-0"
              >
                <ul className="divide-y">
                  {checklistEvaluation.map((item) => {
                    const reviewerChecked = report?.checklist?.[item.label]
                    return (
                      <li key={item.label} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                        <div className="flex items-start gap-2.5">
                          {item.ok ? (
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-risk-r" aria-hidden />
                          ) : (
                            <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                          )}
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium text-foreground">{item.label}</span>
                            {!item.ok && item.reason && (
                              <span className="text-[11px] leading-relaxed text-risk-t">
                                Belum terpenuhi: {item.reason}
                              </span>
                            )}
                            {reviewerChecked !== undefined && (
                              <span className="text-[11px] text-muted-foreground">
                                Verifikasi pemeriksa: {reviewerChecked ? 'Sesuai' : 'Perlu dilengkapi'}
                              </span>
                            )}
                          </div>
                        </div>
                        <Link href={item.href} className="shrink-0 text-[11px] font-medium text-brand hover:underline">
                          Buka
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </Panel>

              <div className="flex flex-col gap-4">
                <Panel title="Ringkasan Pemeriksaan" description="Catatan dari koordinator manajemen risiko (Litbang)">
                  <div className="grid gap-4">
                    <InfoRow label="Konteks Manajemen Risiko">
                      {context ? (context.status === 'diajukan' ? 'Sudah diajukan' : 'Masih draft') : 'Belum diisi'}
                    </InfoRow>
                    <InfoRow label="Catatan Pemeriksa">
                      {report?.reviewerNotes || 'Belum ada catatan pemeriksaan.'}
                    </InfoRow>
                    <InfoRow label="Komentar Revisi">
                      {report?.revisionComments || '-'}
                    </InfoRow>
                  </div>
                </Panel>

                <Panel title="Riwayat Status Laporan" description="Jejak pengajuan dan pemeriksaan" bodyClassName="p-0">
                  <ul className="divide-y">
                    {(!report?.history || report.history.length === 0) && (
                      <li className="px-5 py-8 text-center text-xs text-muted-foreground">
                        Belum ada riwayat pengajuan atau pemeriksaan untuk periode ini.
                      </li>
                    )}
                    {report?.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-3 px-5 py-3 text-xs">
                        <History className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                        <div className="flex flex-1 flex-col gap-0.5">
                          <span className="font-semibold text-foreground">{h.action}</span>
                          <span className="text-muted-foreground">{h.by} · {formatDateTime(h.ts)}</span>
                          {h.note && <span className="text-foreground/90">{h.note}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Template Cetak Laporan Manajemen Risiko Lengkap (tampil di tab template dan selalu tercetak saat window.print) */}
      <div className={cn(tab === 'template' ? 'block' : 'hidden print:block')}>
        <DivisionReportDocument
          divisionName={orgName(user.orgId)}
          year={year}
          status={status}
          context={context}
          risks={unitRisks}
          rtps={unitRtps}
          monitoring={unitMonitoring}
          fallbackSignerName={user.name}
          fallbackSignerPosition={user.position}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={status === 'Perlu Revisi' ? 'Ajukan ulang laporan divisi?' : 'Ajukan laporan divisi?'}
        description={`Setelah diajukan, data Konteks, Risk Register, Analisis, Evaluasi, Treated Risk, dan Monitoring periode ${year} untuk ${orgName(user.orgId)} akan terkunci selama proses pemeriksaan.`}
        confirmLabel={submitting ? 'Mengajukan...' : 'Ya, Ajukan Laporan'}
        onConfirm={handleSubmit}
      />
    </div>
  )
}

export function DivisionReportDocument({
  divisionName,
  year,
  status,
  context,
  risks,
  rtps,
  monitoring,
  fallbackSignerName = '-',
  fallbackSignerPosition = '',
}: {
  divisionName: string
  year: number
  status: ReportStatus
  context?: RiskContext
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  fallbackSignerName?: string
  fallbackSignerPosition?: string
}) {
  const { orgName } = { orgName: () => divisionName }
  const sortedRisks = [...risks].sort(
    (a, b) => ((b.residual ?? b.inherent)?.score ?? 0) - ((a.residual ?? a.inherent)?.score ?? 0),
  )
  const byLevel = LEVEL_ORDER.map((lvl) => ({
    level: lvl,
    count: risks.filter((r) => (r.residual ?? r.inherent)?.level === lvl).length,
  }))
  const handledRisks = risks.filter((r) => rtps.some((t) => t.riskId === r.id) || r.evaluation?.decision === 'Perlu Perlakuan')
  const occurredHandledCount = handledRisks.filter((r) => (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0) > 0).length
  const effectivenessPct =
    handledRisks.length > 0 ? Math.round(((handledRisks.length - occurredHandledCount) / handledRisks.length) * 100) : 100
  const totalOccurrences = risks.reduce((acc, r) => acc + (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0), 0)

  const strategicRows =
    (context?.strategicItems ?? []).filter((i) => i.name.trim()).length > 0
      ? context!.strategicItems!.filter((i) => i.name.trim())
      : (context?.strategicObjective ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `str-${idx}`, name, unit: context?.ownerPosition || divisionName }))

  const businessRows =
    (context?.businessProcessItems ?? []).filter((i) => i.name.trim()).length > 0
      ? context!.businessProcessItems!.filter((i) => i.name.trim())
      : (context?.businessProcess ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `bp-${idx}`, name, unit: context?.ownerPosition || divisionName }))

  const stakeholderRows =
    (context?.stakeholderItems ?? []).filter((i) => i.name.trim()).length > 0
      ? context!.stakeholderItems!.filter((i) => i.name.trim())
      : (context?.stakeholders ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `sh-${idx}`, name, category: 'Internal dan Eksternal' }))

  return (
        <article className="mx-auto flex flex-col gap-7 rounded-2xl border bg-white p-8 text-slate-900 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* Kop Laporan Resmi */}
          <header className="relative overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-r from-[#102d50] via-[#163f69] to-[#1d5f91] p-6 text-white print:rounded-none">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8cc8f4]">
                  Perumda Air Minum Tirta Hita Buleleng · SIMARI THB
                </span>
                <h1 className="text-xl font-bold tracking-tight md:text-2xl">
                  LAPORAN MANAJEMEN RISIKO DIVISI
                </h1>
                <p className="text-sm text-white/90">
                  {divisionName} · Periode Penerapan {year}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1 rounded-lg bg-white/10 px-4 py-2.5 text-xs backdrop-blur md:items-end">
                <span className="text-white/75">Status Laporan</span>
                <span className="text-sm font-bold uppercase tracking-wide text-white">{status}</span>
                <span className="text-[11px] text-white/75">Dicetak: {formatDate(TODAY)}</span>
              </div>
            </div>
          </header>

          {/* Ringkasan Eksekutif */}
          <section className="flex flex-col gap-3 break-inside-avoid">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">★</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Ringkasan Eksekutif Profil Risiko &amp; Pengendalian
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Total Risiko</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{risks.length}</div>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-red-700">Sangat Tinggi</div>
                <div className="text-xl font-bold tabular-nums text-red-700">{byLevel[0].count}</div>
              </div>
              <div className="rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-orange-700">Tinggi</div>
                <div className="text-xl font-bold tabular-nums text-orange-700">{byLevel[1].count}</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-amber-700">Sedang</div>
                <div className="text-xl font-bold tabular-nums text-amber-700">{byLevel[2].count}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Total RTP</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{rtps.length}</div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-emerald-700">Efektivitas RTP</div>
                <div className="text-xl font-bold tabular-nums text-emerald-700">{effectivenessPct}%</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Kejadian Risiko</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{totalOccurrences}</div>
              </div>
            </div>
          </section>

          {/* Bab I: Konteks Manajemen Risiko */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">I</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Penetapan Konteks Manajemen Risiko
              </h2>
            </div>

            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Nama Pemilik Risiko</span>
                <p className="font-semibold text-slate-900">{context?.owner || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Jabatan Pemilik Risiko</span>
                <p className="font-semibold text-slate-900">{context?.ownerPosition || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Nama Koordinator Pengelola Risiko</span>
                <p className="font-semibold text-slate-900">{context?.coordinator || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Jabatan Koordinator Pengelola Risiko</span>
                <p className="font-semibold text-slate-900">{context?.coordinatorPosition || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Periode Penerapan</span>
                <p className="font-semibold text-slate-900">{year}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Selera Risiko</span>
                <p className="font-semibold text-slate-900">{context?.riskAppetite || '10'}</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="no-scrollbar overflow-x-auto">
                <p className="mb-1.5 text-xs font-bold text-[#102d50]">1. Sasaran Strategis / Program Pemilik Risiko / Unit</p>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                      <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Nama Konteks (Sasaran / Program)</th>
                      <th className="w-[40%] border border-slate-300 px-2.5 py-1.5">Unit / Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strategicRows.length === 0 ? (
                      <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                    ) : (
                      strategicRows.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line text-slate-700">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="no-scrollbar overflow-x-auto">
                <p className="mb-1.5 text-xs font-bold text-[#102d50]">2. Proses Bisnis Pemilik Risiko / Unit</p>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                      <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Nama Konteks (Proses Bisnis)</th>
                      <th className="w-[40%] border border-slate-300 px-2.5 py-1.5">Unit / Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {businessRows.length === 0 ? (
                      <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                    ) : (
                      businessRows.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line text-slate-700">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <p className="mb-1.5 text-xs font-bold text-[#102d50]">3. Daftar Pemangku Kepentingan</p>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                    <th className="border border-slate-300 px-2.5 py-1.5">Daftar Pemangku Kepentingan (Internal &amp; Eksternal)</th>
                    <th className="w-48 border border-slate-300 px-2.5 py-1.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {stakeholderRows.length === 0 ? (
                    <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                  ) : (
                    stakeholderRows.map((item, idx) => (
                      <tr key={item.id} className="align-top">
                        <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{item.category}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bab II: Identifikasi Risiko & Root Cause Analysis */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">II</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Identifikasi Risiko &amp; Root Cause Analysis (Risk Register)
              </h2>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Sasaran / Proses Bisnis &amp; Unit</th>
                    <th className="w-32 border border-slate-300 px-2.5 py-2">Kategori Risiko</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pernyataan Risiko</th>
                    <th className="border border-slate-300 px-2.5 py-2">Sebab &amp; Akar Penyebab (RCA)</th>
                    <th className="w-12 border border-slate-300 px-1.5 py-2 text-center">UC/C</th>
                    <th className="border border-slate-300 px-2.5 py-2">Dampak (Pihak Terkena)</th>
                    <th className="w-36 border border-slate-300 px-2.5 py-2">Skenario Fraud</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRisks.length === 0 ? (
                    <tr><td colSpan={8} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada risiko tercatat.</td></tr>
                  ) : (
                    sortedRisks.map((r, idx) => (
                      <tr key={r.id} className="align-top">
                        <td className="border border-slate-300 px-2 py-2 text-center">
                          <div className="font-bold tabular-nums">{idx + 1}</div>
                          <div className="font-mono text-[10px] text-[#1d5f91]">{r.number}</div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div className="font-medium text-slate-900">{r.businessProcess || r.objective}</div>
                          <div className="mt-0.5 text-[10px] text-slate-600">Unit: {r.owner || orgName()}</div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">{r.category}</td>
                        <td className="border border-slate-300 px-2.5 py-2 font-medium text-slate-900">{r.event}</td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div>{r.cause}</div>
                          {r.rca?.rootCause && (
                            <div className="mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
                              RCA: {r.rca.rootCause}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-2 text-center font-bold">{r.causeType}</td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div>{r.impactDesc}</div>
                          {r.stakeholders && (
                            <div className="mt-0.5 text-[10px] text-slate-600">Pihak: {r.stakeholders}</div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-slate-700">
                          {r.fraudScenario || (isFraud(r.category, r.fraudIndicator) ? 'Terindikasi fraud' : '-')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bab III: Analisis, Evaluasi, RTP & Treated Risk */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">III</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Analisis Risiko, Evaluasi, Rencana Tindak Pengendalian &amp; Treated Risk
              </h2>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pernyataan Risiko</th>
                    <th className="w-28 border border-slate-300 px-2 py-2 text-center">Inheren Risk</th>
                    <th className="w-28 border border-slate-300 px-2 py-2 text-center">Residual Risk</th>
                    <th className="border border-slate-300 px-2.5 py-2">Rencana Tindak Pengendalian (RTP)</th>
                    <th className="w-28 border border-slate-300 px-2 py-2 text-center">Jadwal (Bulan)</th>
                    <th className="w-36 border border-slate-300 px-2.5 py-2">Penanggung Jawab</th>
                    <th className="w-32 border border-slate-300 px-2 py-2 text-center">Treated Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRisks.length === 0 ? (
                    <tr><td colSpan={8} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada data analisis dan evaluasi.</td></tr>
                  ) : (
                    sortedRisks.map((r, idx) => {
                      const primaryRtp = rtps.find((t) => t.riskId === r.id && t.status !== 'Dibatalkan') ?? rtps.find((t) => t.riskId === r.id)
                      return (
                        <tr key={r.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            <div className="font-mono text-[10px] text-[#1d5f91]">{r.number}</div>
                            <div className="font-medium text-slate-900">{r.event}</div>
                          </td>
                          <td className="border border-slate-300 px-2 py-2 text-center">
                            {r.inherent ? (
                              <div className="flex flex-col items-center gap-1">
                                <span className="font-mono text-[10px]">P{r.inherent.likelihood}×D{r.inherent.impact}</span>
                                <RiskLevelBadge level={r.inherent.level} score={r.inherent.score} />
                              </div>
                            ) : '-'}
                          </td>
                          <td className="border border-slate-300 px-2 py-2 text-center">
                            {r.residual ? (
                              <div className="flex flex-col items-center gap-1">
                                <span className="font-mono text-[10px]">P{r.residual.likelihood}×D{r.residual.impact}</span>
                                <RiskLevelBadge level={r.residual.level} score={r.residual.score} />
                              </div>
                            ) : '-'}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            {primaryRtp ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="font-semibold text-[#102d50]">{primaryRtp.strategy}</span>
                                <span>{primaryRtp.description}</span>
                                <span className="text-[10px] text-slate-600">Output: {primaryRtp.outputIndicator}</span>
                              </div>
                            ) : (
                              <span className="text-slate-500">-</span>
                            )}
                          </td>
                          <td className="border border-slate-300 px-2 py-2 text-center">
                            {primaryRtp ? formatRtpMonths(primaryRtp.target, primaryRtp.startDate, primaryRtp.endDate) : '-'}
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2">{primaryRtp?.pic ?? '-'}</td>
                          <td className="border border-slate-300 px-2 py-2 text-center">
                            {r.treated ? (
                              <div className="flex flex-col items-center gap-1">
                                <span className="font-mono text-[10px]">P{r.treated.likelihood}×D{r.treated.impact}</span>
                                <RiskLevelBadge level={r.treated.level} score={r.treated.score} />
                              </div>
                            ) : (
                              <span className="text-slate-400">#N/A</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bab IV: Pemantauan Pengendalian & Keterjadian Risiko */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between border-b-2 border-[#1d5f91] pb-1.5">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">IV</span>
                <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                  Pemantauan Pengendalian &amp; Keterjadian Risiko
                </h2>
              </div>
              <span className="text-xs font-semibold text-emerald-700">
                Efektivitas Penanganan Risiko: {effectivenessPct}%
              </span>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Risiko Prioritas &amp; Status RTP</th>
                    <th className="border border-slate-300 px-2.5 py-2">Rencana &amp; Realisasi Pengendalian</th>
                    <th className="w-32 border border-slate-300 px-2 py-2">Waktu Rencana &amp; Realisasi</th>
                    <th className="w-36 border border-slate-300 px-2.5 py-2">Dokumen &amp; Kendala</th>
                    <th className="w-28 border border-slate-300 px-2 py-2 text-center">Kejadian (S1/S2/Tot)</th>
                  </tr>
                </thead>
                <tbody>
                  {rtps.length === 0 ? (
                    <tr><td colSpan={6} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada RTP dalam pemantauan.</td></tr>
                  ) : (
                    rtps.map((rtp, idx) => {
                      const risk = risks.find((r) => r.id === rtp.riskId)
                      const latestMon = monitoring.find((m) => m.rtpId === rtp.id)
                      const effectiveStatus = isOverdue(rtp.endDate, rtp.status) ? 'Terlambat' : rtp.status
                      const s1 = risk?.occurrence?.semester1 ?? 0
                      const s2 = risk?.occurrence?.semester2 ?? 0
                      return (
                        <tr key={rtp.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            <div className="font-mono text-[10px] text-[#1d5f91]">{risk?.number ?? '-'}</div>
                            <div className="font-medium text-slate-900">{risk?.event ?? '-'}</div>
                            <div className="mt-1"><RtpStatusBadge status={effectiveStatus} /></div>
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            <div><span className="font-semibold">Rencana:</span> {rtp.description}</div>
                            <div className="mt-1 text-slate-700">
                              <span className="font-semibold">Realisasi:</span> {latestMon?.actualResult || 'Belum ada realisasi'}
                            </div>
                          </td>
                          <td className="border border-slate-300 px-2 py-2">
                            <div><span className="font-semibold">Rencana:</span> {formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate)}</div>
                            <div className="mt-1">
                              <span className="font-semibold">Realisasi:</span>{' '}
                              {latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'}
                            </div>
                          </td>
                          <td className="border border-slate-300 px-2.5 py-2">
                            <div><span className="font-semibold">Dokumen:</span> {rtp.outputIndicator || 'Laporan'}</div>
                            <div className="mt-1 text-slate-700">
                              <span className="font-semibold">Kendala:</span> {latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'}
                            </div>
                          </td>
                          <td className="border border-slate-300 px-2 py-2 text-center font-semibold tabular-nums">
                            {s1} / {s2} / <span className={s1 + s2 > 0 ? 'text-red-700' : 'text-emerald-700'}>{s1 + s2}</span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Lembar Pengesahan / Tanda Tangan */}
          <footer className="mt-2 grid gap-8 border-t border-slate-300 pt-6 text-xs sm:grid-cols-2 break-inside-avoid">
            <div className="flex flex-col items-center text-center">
              <span className="text-slate-600">Disusun oleh,</span>
              <span className="font-bold text-slate-900">Koordinator Pengelola Risiko</span>
              <div className="h-16" />
              <span className="font-bold underline">{context?.coordinator || fallbackSignerName}</span>
              <span className="text-[11px] text-slate-600">{context?.coordinatorPosition || fallbackSignerPosition}</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="text-slate-600">Buleleng, {formatDate(TODAY)}</span>
              <span className="font-bold text-slate-900">Mengetahui, Pemilik Risiko</span>
              <div className="h-16" />
              <span className="font-bold underline">{context?.owner || fallbackSignerName}</span>
              <span className="text-[11px] text-slate-600">{context?.ownerPosition || divisionName}</span>
            </div>
          </footer>
        </article>
  )
}
