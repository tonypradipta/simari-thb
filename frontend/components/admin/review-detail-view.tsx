'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, ArrowLeft, Building2, CheckCircle2, CircleDashed, Clock, FileText, History, Loader2, Lock, LockOpen, Paperclip, Play, Printer, RotateCcw, Save, ShieldAlert, ShieldCheck, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { FraudBadge, ReportStatusBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { Field, InfoRow, Panel, StatCard } from '@/components/shared/page-header'
import { activeRtps, formatEffectiveness, handlingEffectiveness, quarterlyOccurrences } from '@/components/report/division-report-data'
import { DivisionReportDocument } from '@/components/report/division-report-document'
import { evaluateUnitChecklist } from '@/components/report/unit-checklist'
import { currentYear, formatDateTime, formatMonthOnly, formatRtpMonths } from '@/lib/format'
import { effectiveRtpStatus } from '@/lib/recap'
import { isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore, type ReviewAction } from '@/lib/store'
import type { UnitReport } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Warna tombol konfirmasi mengikuti aksi yang dipilih. */
const REVIEW_BUTTON: Record<ReviewAction, 'action' | 'approve' | 'revise' | 'default'> = {
  mulai: 'action',
  setujui: 'approve',
  revisi: 'revise',
  kunci: 'default',
  buka: 'revise',
}

export function ReviewDetailView({ id }: { id: string }) {
  const { ready, reports, orgs, risks, rtps, monitoring, attachments, contexts, settings, reviewReport, updateReportReview } = useStore()
  const orgName = useOrgName()

  const persistedReport = reports.find((r) => r.id === id)
  const fallbackMatch = !persistedReport ? id.match(/^rep-(.+)-(\d{4})$/) : null
  const orgId = persistedReport?.orgId ?? fallbackMatch?.[1] ?? ''
  const year = persistedReport?.year ?? (fallbackMatch ? Number(fallbackMatch[2]) : currentYear())

  const report: UnitReport | null = useMemo(() => {
    if (persistedReport) return persistedReport
    if (!orgId || !orgs.some((o) => o.id === orgId)) return null
    return {
      id,
      orgId,
      year,
      status: 'Draft',
      checklist: {},
      reviewerNotes: '',
      revisionComments: '',
      history: [],
    }
  }, [persistedReport, id, orgId, year, orgs])

  const [tab, setTab] = useState<'review' | 'context' | 'evaluation' | 'template'>('review')
  const [notes, setNotes] = useState(report?.reviewerNotes ?? '')
  const [actionModal, setActionModal] = useState<{ action: ReviewAction; title: string; requireNote: boolean } | null>(null)
  const [actionNote, setActionNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (report) setNotes(report.reviewerNotes ?? '')
  }, [report])

  if (!ready) return null

  if (!report) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p className="text-sm font-medium">Laporan divisi tidak ditemukan.</p>
        <Button variant="outline" render={<Link href="/admin/pemeriksaan" />}><ArrowLeft /> Kembali ke Pemeriksaan</Button>
      </div>
    )
  }

  const divisionName = orgName(report.orgId)
  const scope = descendantIds(orgs, report.orgId)
  const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === report.year && r.status !== 'arsip')
  const unitRiskIds = new Set(unitRisks.map((r) => r.id))
  const unitRtps = rtps.filter((t) => unitRiskIds.has(t.riskId))
  const unitRtpIds = new Set(unitRtps.map((t) => t.id))
  const unitMonitoring = monitoring.filter((m) => unitRtpIds.has(m.rtpId))
  const unitAttachments = attachments.filter((a) => unitRiskIds.has(a.riskId))
  const unitContext = contexts.find((c) => c.orgId === report.orgId && c.year === report.year)

  const sortedRisks = [...unitRisks].sort(
    (a, b) => ((b.residual ?? b.inherent)?.score ?? 0) - ((a.residual ?? a.inherent)?.score ?? 0),
  )

  const checklistItems = evaluateUnitChecklist({
    context: unitContext,
    unitRisks,
    unitRtps,
    unitMonitoring,
    unitAttachments,
    treatedEnabled: settings.treatedAssessmentEnabled,
  })

  const effectivenessPct = handlingEffectiveness(unitRisks, unitRtps)
  const totalOccurrences = unitRisks.reduce((acc, r) => acc + quarterlyOccurrences(r).reduce((a, b) => a + b, 0), 0)

  const strategicRows =
    (unitContext?.strategicItems ?? []).filter((i) => i.name.trim()).length > 0
      ? unitContext!.strategicItems!.filter((i) => i.name.trim())
      : (unitContext?.strategicObjective ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `str-${idx}`, name, unit: unitContext?.ownerPosition || divisionName }))

  const businessRows =
    (unitContext?.businessProcessItems ?? []).filter((i) => i.name.trim()).length > 0
      ? unitContext!.businessProcessItems!.filter((i) => i.name.trim())
      : (unitContext?.businessProcess ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `bp-${idx}`, name, unit: unitContext?.ownerPosition || divisionName }))

  const stakeholderRows =
    (unitContext?.stakeholderItems ?? []).filter((i) => i.name.trim()).length > 0
      ? unitContext!.stakeholderItems!.filter((i) => i.name.trim())
      : (unitContext?.stakeholders ?? '')
          .split(/[;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name, idx) => ({ id: `sh-${idx}`, name, category: 'Internal dan Eksternal' }))

  const toggleChecklist = async (label: string, checked: boolean) => {
    if (!persistedReport) return
    try {
      await updateReportReview(report.id, {
        checklist: { ...report.checklist, [label]: checked },
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui checklist')
    }
  }

  const saveNotes = async () => {
    if (!persistedReport) return
    setBusy(true)
    try {
      await updateReportReview(report.id, { reviewerNotes: notes })
      toast.success('Catatan pemeriksa disimpan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan')
    } finally {
      setBusy(false)
    }
  }

  const runAction = async () => {
    if (!actionModal || !persistedReport) return
    if (actionModal.requireNote && !actionNote.trim()) {
      toast.error('Keterangan / alasan wajib diisi.')
      return
    }
    setBusy(true)
    try {
      await reviewReport(report.id, actionModal.action, actionNote.trim())
      toast.success(`Aksi "${actionModal.title}" berhasil dijalankan`)
      setActionModal(null)
      setActionNote('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses pemeriksaan')
    } finally {
      setBusy(false)
    }
  }

  const canStart = persistedReport && ['Diajukan', 'Diajukan Ulang'].includes(report.status)
  const canApprove = persistedReport && ['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'].includes(report.status)
  const canRevise = persistedReport && ['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'].includes(report.status)
  const canLock = persistedReport && report.status === 'Disetujui'
  const canReopen = persistedReport && ['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(report.status)

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-col gap-4">
        <Link href="/admin/pemeriksaan" className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Pemeriksaan Laporan
        </Link>

        <div className="flex flex-col gap-4 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-sky">Pemeriksaan Laporan Periode {report.year}</span>
            <h1 className="text-xl font-semibold md:text-2xl">{divisionName}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ReportStatusBadge status={report.status} />
              <span className="text-primary-foreground/80">
                {report.submittedAt ? `Diajukan ${formatDateTime(report.submittedAt)}` : 'Belum diajukan oleh divisi'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer /> Cetak Laporan
            </Button>
            {persistedReport && (
              <>
                {canStart && (
                  <Button variant="action" onClick={() => { setActionNote(''); setActionModal({ action: 'mulai', title: 'Mulai Pemeriksaan', requireNote: false }) }}>
                    <Play /> Mulai Periksa
                  </Button>
                )}
                {canRevise && (
                  <Button variant="revise" onClick={() => { setActionNote(''); setActionModal({ action: 'revisi', title: 'Minta Revisi', requireNote: true }) }}>
                    <RotateCcw /> Minta Revisi
                  </Button>
                )}
                {canApprove && (
                  <Button variant="approve" onClick={() => { setActionNote(''); setActionModal({ action: 'setujui', title: 'Setujui Laporan', requireNote: false }) }}>
                    <CheckCircle2 /> Setujui
                  </Button>
                )}
                {canLock && (
                  <Button variant="secondary" onClick={() => { setActionNote(''); setActionModal({ action: 'kunci', title: 'Kunci Laporan', requireNote: false }) }}>
                    <Lock /> Kunci
                  </Button>
                )}
                {canReopen && (
                  <Button variant="secondary" onClick={() => { setActionNote(''); setActionModal({ action: 'buka', title: 'Buka Kembali Laporan', requireNote: true }) }}>
                    <LockOpen /> Buka Kembali
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {report.changedAfterReopen && (
        <p className="no-print flex items-center gap-2 rounded-lg border border-risk-t/40 bg-risk-t/10 px-4 py-3 text-xs text-foreground">
          <AlertTriangle className="size-4 shrink-0 text-risk-t" />
          Laporan ini pernah dibuka kembali setelah disetujui/dikonsolidasi. Perubahan data sumber akan menandai batch konsolidasi terkait.
        </p>
      )}

      <div className="no-print grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard tone="brand" label="Total Risiko" value={unitRisks.length} icon={FileText} />
        <StatCard label="Total RTP" value={activeRtps(unitRtps).length} icon={ShieldCheck} />
        <StatCard tone="sr" label="Efektivitas Penanganan" value={formatEffectiveness(effectivenessPct)} icon={TrendingUp} />
        <StatCard label="Kejadian Risiko" value={totalOccurrences} hint="Triwulan I–IV" icon={Activity} />
        <StatCard label="Lampiran Bukti" value={unitAttachments.length} icon={Paperclip} />
      </div>

      <div className="no-print">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="gap-4">
          <div className="overflow-x-auto">
            <TabsList>
              <TabsTrigger value="review">Pemeriksaan &amp; Checklist</TabsTrigger>
              <TabsTrigger value="context">Konteks &amp; Risk Register ({unitRisks.length})</TabsTrigger>
              <TabsTrigger value="evaluation">Evaluasi, RTP &amp; Monitoring ({unitRtps.length})</TabsTrigger>
              <TabsTrigger value="template">Template Cetak Laporan</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="review" className="m-0">
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Checklist Verifikasi Pemeriksa"
                description={persistedReport ? 'Indikator otomatis membantu verifikasi kelengkapan; centang item yang sesuai' : 'Checklist aktif setelah divisi mengajukan laporan'}
                bodyClassName="p-0"
              >
                <ul className="divide-y">
                  {checklistItems.map((item) => (
                    <li key={item.label} className="flex items-start justify-between gap-3 px-5 py-3 text-xs">
                      <label className="flex cursor-pointer items-start gap-3">
                        <Checkbox
                          className="mt-0.5"
                          disabled={!persistedReport}
                          checked={!!report.checklist[item.label]}
                          onCheckedChange={(v) => toggleChecklist(item.label, !!v)}
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className="font-medium leading-relaxed text-foreground">{item.label}</span>
                          {(item.ok ? item.note : item.reason) && (
                            <span className={cn('text-[11px] leading-relaxed', item.ok ? 'text-muted-foreground' : 'text-risk-t')}>
                              {item.ok ? item.note : item.reason}
                            </span>
                          )}
                        </span>
                      </label>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                          item.ok ? 'bg-risk-r/15 text-risk-r' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {item.ok ? <CheckCircle2 className="size-3" /> : <CircleDashed className="size-3" />}
                        {item.ok ? 'Lengkap' : 'Belum'}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>

              <div className="flex flex-col gap-4">
                <Panel title="Ringkasan Konteks &amp; Catatan Pemeriksa">
                  <div className="flex flex-col gap-4">
                    <div className="grid gap-3 rounded-lg bg-muted/45 p-3.5 text-xs sm:grid-cols-2">
                      <InfoRow label="Status Konteks MR">
                        {unitContext ? (unitContext.status === 'diajukan' ? 'Diajukan' : 'Draft') : 'Belum diisi'}
                      </InfoRow>
                      <InfoRow label="Selera Risiko">{unitContext?.riskAppetite || '10'}</InfoRow>
                      <InfoRow label="Pemilik Risiko">{unitContext?.owner || '-'}</InfoRow>
                      <InfoRow label="Koordinator MR">{unitContext?.coordinator || '-'}</InfoRow>
                    </div>
                    <Field label="Catatan Pemeriksa" htmlFor="rev-notes">
                      <Textarea
                        id="rev-notes"
                        rows={3}
                        disabled={!persistedReport}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Catatan hasil pemeriksaan Bagian Litbang"
                      />
                    </Field>
                    {persistedReport && (
                      <div className="flex justify-end">
                        <Button size="sm" disabled={busy} onClick={saveNotes}>
                          {busy ? <Loader2 className="animate-spin" /> : <Save />} Simpan Catatan
                        </Button>
                      </div>
                    )}
                  </div>
                </Panel>

                <Panel title="Riwayat Pemeriksaan" bodyClassName="p-0">
                  <ul className="divide-y">
                    {report.history.length === 0 && (
                      <li className="px-5 py-6 text-center text-xs text-muted-foreground">Belum ada riwayat status.</li>
                    )}
                    {report.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-3 px-5 py-3 text-xs">
                        <History className="mt-0.5 size-4 shrink-0 text-brand" />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-foreground">{h.action}</span>
                          <span className="text-muted-foreground">{h.by} · {formatDateTime(h.ts)}</span>
                          {h.note && <span>{h.note}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="context" className="m-0 flex flex-col gap-5">
            <Panel title="Konteks Manajemen Risiko Divisi" description="Identitas, sasaran strategis/program, proses bisnis, pemangku kepentingan, dan selera risiko">
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 rounded-lg bg-muted/40 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  <InfoRow label="Nama Pemilik Risiko">{unitContext?.owner || '-'}</InfoRow>
                  <InfoRow label="Jabatan Pemilik Risiko">{unitContext?.ownerPosition || '-'}</InfoRow>
                  <InfoRow label="Selera Risiko">{unitContext?.riskAppetite || '10'}</InfoRow>
                  <InfoRow label="Nama Koordinator Pengelola">{unitContext?.coordinator || '-'}</InfoRow>
                  <div className="sm:col-span-2">
                    <InfoRow label="Jabatan Koordinator Pengelola">{unitContext?.coordinatorPosition || '-'}</InfoRow>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b bg-muted/60 text-left font-semibold">
                          <th className="w-10 border-r px-2.5 py-2 text-center">No</th>
                          <th className="border-r px-3 py-2">1. Sasaran Strategis / Program</th>
                          <th className="px-3 py-2">Unit / Bagian</th>
                        </tr>
                      </thead>
                      <tbody>
                        {strategicRows.length === 0 ? (
                          <tr><td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">Belum ada data</td></tr>
                        ) : (
                          strategicRows.map((item, idx) => (
                            <tr key={item.id} className="border-b align-top last:border-0">
                              <td className="border-r px-2.5 py-2 text-center tabular-nums">{idx + 1}</td>
                              <td className="border-r px-3 py-2">{item.name}</td>
                              <td className="px-3 py-2 whitespace-pre-line text-muted-foreground">{item.unit || '-'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b bg-muted/60 text-left font-semibold">
                          <th className="w-10 border-r px-2.5 py-2 text-center">No</th>
                          <th className="border-r px-3 py-2">2. Proses Bisnis</th>
                          <th className="px-3 py-2">Unit / Bagian</th>
                        </tr>
                      </thead>
                      <tbody>
                        {businessRows.length === 0 ? (
                          <tr><td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">Belum ada data</td></tr>
                        ) : (
                          businessRows.map((item, idx) => (
                            <tr key={item.id} className="border-b align-top last:border-0">
                              <td className="border-r px-2.5 py-2 text-center tabular-nums">{idx + 1}</td>
                              <td className="border-r px-3 py-2">{item.name}</td>
                              <td className="px-3 py-2 whitespace-pre-line text-muted-foreground">{item.unit || '-'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b bg-muted/60 text-left font-semibold">
                        <th className="w-10 border-r px-2.5 py-2 text-center">No</th>
                        <th className="border-r px-3 py-2">3. Daftar Pemangku Kepentingan (Internal &amp; Eksternal)</th>
                        <th className="w-48 px-3 py-2">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stakeholderRows.length === 0 ? (
                        <tr><td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">Belum ada data</td></tr>
                      ) : (
                        stakeholderRows.map((item, idx) => (
                          <tr key={item.id} className="border-b align-top last:border-0">
                            <td className="border-r px-2.5 py-2 text-center tabular-nums">{idx + 1}</td>
                            <td className="border-r px-3 py-2">{item.name}</td>
                            <td className="px-3 py-2">{item.category}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>

            <Panel title={`Daftar Identifikasi Risiko Divisi (${sortedRisks.length})`} description="Kartu detail Risk Register lengkap termasuk penyebab RCA, UC/C, dampak, dan skenario fraud">
              {sortedRisks.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">Divisi belum mencatat risiko pada periode {report.year}.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {sortedRisks.map((r, idx) => {
                    const fraud = isFraud(r.category, r.fraudIndicator)
                    return (
                      <div key={r.id} className="rounded-xl border bg-background p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="flex size-6 items-center justify-center rounded bg-brand/10 font-bold tabular-nums text-brand">{idx + 1}</span>
                            <Link href={`/admin/risk-register/${r.id}`} className="tabular-nums font-semibold text-brand hover:underline">{r.number}</Link>
                            <span className="rounded-full border px-2 py-0.5 text-[11px]">{r.category}</span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">{r.causeType}</span>
                            {fraud && <FraudBadge />}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="text-muted-foreground">Inh:</span><RiskLevelBadge level={r.inherent?.level} score={r.inherent?.score} />
                            <span className="text-muted-foreground">Res:</span><RiskLevelBadge level={r.residual?.level} score={r.residual?.score} />
                            <span className="text-muted-foreground">Trt:</span><RiskLevelBadge level={r.treated?.level} score={r.treated?.score} />
                          </div>
                        </div>
                        <p className="mt-2.5 text-sm font-semibold text-foreground">{r.event}</p>
                        <div className="mt-3 grid gap-2.5 rounded-lg bg-muted/35 p-3 text-xs md:grid-cols-2">
                          <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Sasaran / Proses Bisnis</span><p>{r.businessProcess || r.objective}</p></div>
                          <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Unit / Bagian</span><p>{r.owner || divisionName}</p></div>
                          <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Sebab {r.rca?.rootCause ? '& RCA' : ''}</span><p>{r.cause}{r.rca?.rootCause ? ` (RCA: ${r.rca.rootCause})` : ''}</p></div>
                          <div><span className="text-[11px] font-semibold uppercase text-muted-foreground">Dampak (Pihak Terkena)</span><p>{r.impactDesc}{r.stakeholders ? ` · Pihak: ${r.stakeholders}` : ''}</p></div>
                          {(fraud || r.fraudScenario) && (
                            <div className="rounded border border-lvl-st/25 bg-lvl-st/5 p-2 md:col-span-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase text-lvl-st"><ShieldAlert className="size-3" /> Skenario Fraud</span>
                              <p>{r.fraudScenario || 'Terindikasi fraud (skenario belum dirinci)'}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Panel>
          </TabsContent>

          <TabsContent value="evaluation" className="m-0 flex flex-col gap-4">
            <Panel title="Evaluasi Risiko, RTP, Treated Risk &amp; Pemantauan Pengendalian" description="Rincian rencana tindak pengendalian (jadwal bulan), proyeksi Treated Risk, serta realisasi monitoring dan keterjadian risiko">
              {sortedRisks.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">Belum ada data evaluasi dan monitoring pada periode {report.year}.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {sortedRisks.map((r, idx) => {
                    // RTP yang dibatalkan tetap ditampilkan, setelah yang aktif.
                    const plans = unitRtps
                      .filter((t) => t.riskId === r.id)
                      .sort((a, b) => Number(a.status === 'Dibatalkan') - Number(b.status === 'Dibatalkan'))
                    const quarters = quarterlyOccurrences(r)
                    const occurrenceTotal = quarters.reduce((a, b) => a + b, 0)
                    return (
                      <div key={r.id} className="rounded-xl border bg-background p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex size-6 items-center justify-center rounded bg-brand/10 font-bold tabular-nums text-brand">{idx + 1}</span>
                            <span className="tabular-nums font-semibold text-brand">{r.number}</span>
                            <span className="font-semibold text-foreground">{r.event}</span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">{plans.length} RTP</span>
                        </div>

                        <div className="mt-3 grid gap-3 lg:grid-cols-3">
                          <div className="flex flex-col gap-3 lg:col-span-2">
                            {plans.length === 0 && (
                              <div className="rounded-lg bg-muted/35 p-3">
                                <span className="text-[11px] font-semibold uppercase text-brand">Rencana Tindak Pengendalian (RTP)</span>
                                <p className="mt-1.5 italic text-muted-foreground">Belum ada RTP</p>
                              </div>
                            )}
                            {plans.map((plan, planIdx) => {
                              const entries = unitMonitoring.filter((m) => m.rtpId === plan.id)
                              const latestMon = entries[0]
                              return (
                                <div key={plan.id} className="grid gap-3 rounded-lg bg-muted/35 p-3 md:grid-cols-2">
                                  <div className="flex flex-col gap-1">
                                    <div className="mb-0.5 flex flex-wrap items-center gap-2">
                                      <span className="text-[11px] font-semibold uppercase text-brand">
                                        RTP{plans.length > 1 ? ` ${planIdx + 1} dari ${plans.length}` : ''}
                                      </span>
                                      <RtpStatusBadge status={effectiveRtpStatus(plan)} />
                                    </div>
                                    <span className="font-semibold">{plan.strategy}</span>
                                    <p>{plan.description}</p>
                                    <span className="text-muted-foreground">Output: {plan.outputIndicator}</span>
                                    <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock className="size-3" /> Jadwal: <strong>{formatRtpMonths(plan.target, plan.startDate, plan.endDate)}</strong></span>
                                    <span className="inline-flex items-center gap-1 text-muted-foreground"><Building2 className="size-3" /> PIC: {plan.pic}</span>
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <span className="mb-0.5 text-[11px] font-semibold uppercase text-brand">
                                      Realisasi &amp; Kendala{entries.length > 1 ? ` (terbaru dari ${entries.length} catatan)` : ''}
                                    </span>
                                    <p><span className="font-semibold">Realisasi:</span> {latestMon?.actualResult || 'Belum ada realisasi'}</p>
                                    <p><span className="font-semibold">Waktu Realisasi:</span> {latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'}</p>
                                    <p><span className="font-semibold">Kendala:</span> {latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'}</p>
                                    <p><span className="font-semibold">Efektivitas:</span> {latestMon?.effectiveness ?? 'Belum Dinilai'}</p>
                                  </div>
                                </div>
                              )
                            })}
                          </div>

                          <div className="flex flex-col justify-between gap-2 rounded-lg border bg-risk-r/5 p-3">
                            <div>
                              <span className="text-[11px] font-semibold uppercase text-risk-r">Treated Risk &amp; Keterjadian</span>
                              <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-muted-foreground">Treated Risk:</span>
                                {r.treated ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="tabular-nums font-semibold">P{r.treated.likelihood}×D{r.treated.impact}</span>
                                    <RiskLevelBadge level={r.treated.level} score={r.treated.score} />
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">#N/A</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between border-t pt-2">
                              <span className="text-muted-foreground">Kejadian (TW I / II / III / IV / Total):</span>
                              <span className="font-bold tabular-nums">{quarters.join(' / ')} / <span className={occurrenceTotal > 0 ? 'text-risk-st' : 'text-risk-r'}>{occurrenceTotal}</span></span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Panel>
          </TabsContent>
        </Tabs>
      </div>

      {/* Template Cetak Laporan (tampil pada tab template dan otomatis saat print) */}
      <div className={cn(tab === 'template' ? 'block' : 'hidden print:block')}>
        <DivisionReportDocument
          divisionName={divisionName}
          year={report.year}
          status={report.status}
          context={unitContext}
          risks={unitRisks}
          rtps={unitRtps}
          monitoring={unitMonitoring}
          attachments={unitAttachments}
          fallbackSignerName={unitContext?.owner || divisionName}
          fallbackSignerPosition={unitContext?.ownerPosition || divisionName}
        />
      </div>

      <Dialog open={!!actionModal} onOpenChange={(o) => !o && setActionModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{actionModal?.title}</DialogTitle>
            <DialogDescription>{divisionName} – Periode {report.year}</DialogDescription>
          </DialogHeader>
          <Field label={actionModal?.requireNote ? 'Alasan / Catatan Revisi' : 'Catatan (opsional)'} htmlFor="rev-act-note" required={actionModal?.requireNote}>
            <Textarea
              id="rev-act-note"
              rows={3}
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
              placeholder={actionModal?.requireNote ? 'Tuliskan bagian yang perlu direvisi oleh pemilik risiko...' : 'Catatan tambahan untuk jejak pemeriksaan'}
            />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setActionModal(null)}>Batal</Button>
            <Button variant={actionModal ? REVIEW_BUTTON[actionModal.action] : 'default'} disabled={busy} onClick={runAction}>
              {busy ? <Loader2 className="animate-spin" /> : null} Konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
