'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleDashed, ClipboardCheck, Download, FileText, History, Loader2, Printer, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ReportStatusBadge } from '@/components/shared/badges'
import { InfoRow, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { today, formatDate, formatDateTime } from '@/lib/format'
import { reportDeadline, yearStatus } from '@/lib/recap'
import { LEVEL_ORDER, isFraud } from '@/lib/risk-engine'
import { useOrgName, useScopedRisks, useStore } from '@/lib/store'
import type { ReportStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { evaluateUnitChecklist } from '@/components/report/unit-checklist'
import { activeRtps } from '@/components/report/division-report-data'
import { exportDivisionReportExcel } from '@/components/report/division-report-excel'
import { DivisionReportDocument } from '@/components/report/division-report-document'

const SUBMITTABLE: ReportStatus[] = ['Draft', 'Perlu Revisi']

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
    settings,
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
  const deadline = reportDeadline(periods, year, today())
  const periodClosed = yearStatus(periods, year) !== 'aktif'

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
    () => fraudRisks.filter((r) => !activeRtps(unitRtps).some((t) => t.riskId === r.id)),
    [fraudRisks, unitRtps],
  )

  const checklistEvaluation = useMemo(
    () =>
      evaluateUnitChecklist({
        context,
        unitRisks,
        unitRtps,
        unitMonitoring,
        unitAttachments,
        treatedEnabled: settings.treatedAssessmentEnabled,
      }),
    [context, unitRisks, unitRtps, unitMonitoring, unitAttachments, settings.treatedAssessmentEnabled],
  )

  if (!ready || !user) return null

  const allChecklistPassed = checklistEvaluation.every((item) => item.ok)
  const canSubmit = !periodClosed && SUBMITTABLE.includes(status) && unitRisks.length > 0 && fraudWithoutRtp.length === 0 && allChecklistPassed
  const byLevel = LEVEL_ORDER.map((lvl) => ({
    level: lvl,
    count: unitRisks.filter((r) => (r.residual ?? r.inherent)?.level === lvl).length,
  }))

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

  const exportExcel = () => {
    exportDivisionReportExcel({
      divisionName: orgName(user.orgId),
      year,
      status,
      context,
      risks: unitRisks,
      rtps: unitRtps,
      monitoring: unitMonitoring,
      attachments: unitAttachments,
      fallbackSignerName: user.name,
      fallbackSignerPosition: user.position,
    })
    logExport(`Laporan Divisi ${orgName(user.orgId)} ${year} (${unitRisks.length} risiko) [Excel]`)
    toast.success('Laporan divisi lengkap diunduh ke Excel (.xlsx)')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print">
        <PageHeader
          title="Laporan Divisi"
          description={`Pengajuan, status pemeriksaan, dan template cetak laporan lengkap ${orgName(user.orgId)} – Periode ${year}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={exportExcel}>
                <Download /> Unduh Excel
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Cetak / PDF
              </Button>
              {canSubmit && (
                <Button
                  variant="action"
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
              <span className="font-heading text-xl font-semibold">{status}</span>
              <ReportStatusBadge status={status} />
            </div>
            <p className="text-xs leading-relaxed text-primary-foreground/80">
              {report?.submittedAt
                ? `Terakhir diajukan pada ${formatDateTime(report.submittedAt)}`
                : 'Laporan belum diajukan. Lengkapi seluruh komponen risiko sebelum mengajukan.'}
              {deadline ? ` · Batas pengajuan: ${formatDate(deadline)}` : ''}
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

        {!periodClosed && SUBMITTABLE.includes(status) && unitRisks.length === 0 && (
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
          <StatCard label="Total RTP" value={activeRtps(unitRtps).length} icon={ClipboardCheck} />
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
                            {item.ok && item.note && <span className="text-[11px] text-muted-foreground">{item.note}</span>}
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
          attachments={unitAttachments}
          fallbackSignerName={user.name}
          fallbackSignerPosition={user.position}
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={status === 'Perlu Revisi' ? 'Ajukan ulang laporan divisi?' : 'Ajukan laporan divisi?'}
        description={`Setelah diajukan, data Konteks, Risk Register, Analisis, Evaluasi, Treated Risk, dan Monitoring periode ${year} untuk ${orgName(user.orgId)} akan terkunci selama proses pemeriksaan. Setelah disetujui, Monitoring dan Keterjadian Risiko dapat diisi kembali sampai periode ditutup.`}
        confirmLabel={submitting ? 'Mengajukan...' : 'Ya, Ajukan Laporan'}
        onConfirm={handleSubmit}
      />
    </div>
  )
}
