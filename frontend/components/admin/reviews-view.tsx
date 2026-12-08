'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CircleDashed,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  History,
  Loader2,
  Lock,
  LockOpen,
  Paperclip,
  Play,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { FraudBadge, ReportStatusBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, InfoRow, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { DivisionReportDocument, evaluateUnitChecklist } from '@/components/risk/unit-report-view'
import { formatDateTime, formatMonthOnly, formatRtpMonths, isOverdue } from '@/lib/format'
import { isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore, type ReviewAction } from '@/lib/store'
import type { ReportStatus, UnitReport } from '@/lib/types'
import { cn } from '@/lib/utils'

type ReviewDisplayStatus = 'Belum Diperiksa' | 'Disetujui' | 'Perlu Revisi'

const REVIEW_STATUS_FILTERS: ReviewDisplayStatus[] = [
  'Belum Diperiksa',
  'Disetujui',
  'Perlu Revisi',
]

function toReviewDisplayStatus(status: ReportStatus): ReviewDisplayStatus {
  if (status === 'Perlu Revisi') return 'Perlu Revisi'
  if (['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)) return 'Disetujui'
  return 'Belum Diperiksa'
}

function isApprovedReport(status: ReportStatus): boolean {
  return ['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)
}

function ReviewStatusBadge({ status }: { status: ReviewDisplayStatus }) {
  const cls =
    status === 'Disetujui'
      ? 'bg-risk-r/15 text-risk-r'
      : status === 'Perlu Revisi'
        ? 'bg-risk-t/15 text-risk-t'
        : 'bg-accent text-accent-foreground'
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium', cls)}>
      {status}
    </span>
  )
}

interface ReviewRow {
  id: string
  orgId: string
  orgName: string
  status: ReportStatus
  displayStatus: ReviewDisplayStatus
  submittedAt?: string
  riskCount: number
  rtpCount: number
  checklistDone: number
  checklistTotal: number
  effectivenessPct: number
  fraudCount: number
  hasPersistedReport: boolean
}

export function ReviewsListView() {
  const { ready, orgs, risks, rtps, monitoring, attachments, contexts, reports, year, deleteReport } = useStore()
  const router = useRouter()

  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteTarget, setDeleteTarget] = useState<ReviewRow | null>(null)

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit), [orgs])

  const allSubmittedCompleteRows: ReviewRow[] = useMemo(() => {
    return reportingUnits
      .map((org): ReviewRow | null => {
        const rep = reports.find((r) => r.orgId === org.id && r.year === year)
        const scope = descendantIds(orgs, org.id)
        const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === year && r.status !== 'arsip')
        const unitRiskIds = new Set(unitRisks.map((r) => r.id))
        const unitRtps = rtps.filter((t) => unitRiskIds.has(t.riskId))
        const unitRtpIds = new Set(unitRtps.map((t) => t.id))
        const unitMonitoring = monitoring.filter((m) => unitRtpIds.has(m.rtpId))
        const unitAttCount = attachments.filter((a) => unitRiskIds.has(a.riskId)).length
        const unitContext = contexts.find((c) => c.orgId === org.id && c.year === year)

        const autoChecks = evaluateUnitChecklist({
          context: unitContext,
          unitRisks,
          unitRtps,
          unitMonitoring,
          unitAttachmentsCount: unitAttCount,
        })
        const checklistDone = autoChecks.filter((c) => c.ok).length
        const checklistTotal = autoChecks.length
        const status: ReportStatus = rep?.status ?? 'Draft'

        // Apabila di user masih draft atau belum lengkap, jangan tampilkan di admin
        if (!rep || status === 'Draft' || checklistDone < checklistTotal) {
          return null
        }

        const handledRisks = unitRisks.filter((r) => unitRtps.some((t) => t.riskId === r.id) || r.evaluation?.decision === 'Perlu Perlakuan')
        const occurredCount = handledRisks.filter((r) => (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0) > 0).length
        const effectivenessPct =
          handledRisks.length > 0 ? Math.round(((handledRisks.length - occurredCount) / handledRisks.length) * 100) : 100

        const fraudCount = unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator)).length
        return {
          id: rep.id,
          orgId: org.id,
          orgName: org.name,
          status,
          displayStatus: toReviewDisplayStatus(status),
          submittedAt: rep.submittedAt,
          riskCount: unitRisks.length,
          rtpCount: unitRtps.length,
          checklistDone,
          checklistTotal,
          effectivenessPct,
          fraudCount,
          hasPersistedReport: true,
        }
      })
      .filter((r): r is ReviewRow => r !== null)
  }, [reportingUnits, reports, orgs, risks, rtps, monitoring, attachments, contexts, year])

  const rows: ReviewRow[] = useMemo(() => {
    const query = q.trim().toLowerCase()
    return allSubmittedCompleteRows.filter((r) => {
      if (statusFilter !== 'all' && r.displayStatus !== statusFilter) return false
      if (query && !r.orgName.toLowerCase().includes(query)) return false
      return true
    })
  }, [allSubmittedCompleteRows, q, statusFilter])

  if (!ready) return null

  const waitingCount = allSubmittedCompleteRows.filter((r) => r.displayStatus === 'Belum Diperiksa').length
  const revisionCount = allSubmittedCompleteRows.filter((r) => r.displayStatus === 'Perlu Revisi').length
  const approvedCount = allSubmittedCompleteRows.filter((r) => r.displayStatus === 'Disetujui').length

  const columns: Column<ReviewRow>[] = [
    {
      key: 'unit',
      header: 'Divisi',
      sortValue: (r) => r.orgName,
      cell: (r) => <span className="font-medium text-foreground">{r.orgName}</span>,
    },
    {
      key: 'risks',
      header: 'Risiko & RTP',
      sortValue: (r) => r.riskCount,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="tabular-nums font-medium">{r.riskCount} risiko · {r.rtpCount} RTP</span>
          {r.fraudCount > 0 && <span className="text-[11px] text-risk-st">({r.fraudCount} fraud)</span>}
        </div>
      ),
    },
    {
      key: 'readiness',
      header: 'Kelengkapan',
      sortValue: (r) => r.checklistDone,
      cell: (r) => (
        <div className="flex items-center gap-2 text-xs">
          <span className={cn('font-semibold tabular-nums', r.checklistDone === r.checklistTotal ? 'text-risk-r' : 'text-muted-foreground')}>
            {r.checklistDone}/{r.checklistTotal} syarat
          </span>
          <span className="text-[11px] text-muted-foreground">· Efektivitas {r.effectivenessPct}%</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status Laporan',
      sortValue: (r) => r.displayStatus,
      cell: (r) => <ReviewStatusBadge status={r.displayStatus} />,
    },
    {
      key: 'submitted',
      header: 'Diajukan',
      sortValue: (r) => r.submittedAt ?? '',
      className: 'text-xs text-muted-foreground whitespace-nowrap',
      cell: (r) => (r.submittedAt ? formatDateTime(r.submittedAt) : 'Belum diajukan'),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-40 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {r.displayStatus === 'Belum Diperiksa' ? (
            <Button
              size="sm"
              className="bg-brand-gradient"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/admin/pemeriksaan/${r.id}`)
              }}
            >
              <Eye /> Periksa
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/admin/pemeriksaan/${r.id}`)
              }}
            >
              <Eye /> Detail
            </Button>
          )}
          {!isApprovedReport(r.status) && (
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              aria-label={`Hapus laporan ${r.orgName}`}
              onClick={(e) => {
                e.stopPropagation()
                setDeleteTarget(r)
              }}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pemeriksaan Laporan"
        description={`Tinjau laporan divisi yang sudah diajukan dan lengkap – Periode ${year}`}
      />

      <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Laporan Siap Periksa" value={allSubmittedCompleteRows.length} icon={ClipboardCheck} />
        <StatCard label="Belum Diperiksa" value={waitingCount} />
        <StatCard label="Perlu Revisi" value={revisionCount} />
        <StatCard label="Disetujui" value={approvedCount} />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama divisi..."
              className="pl-9"
              aria-label="Cari divisi laporan"
            />
          </div>
          <SimpleSelect
            ariaLabel="Filter status laporan"
            className="w-full sm:w-52"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[{ value: 'all', label: 'Semua status' }, ...REVIEW_STATUS_FILTERS]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          onRowClick={(r) => router.push(`/admin/pemeriksaan/${r.id}`)}
          emptyTitle="Belum ada laporan yang siap diperiksa"
          emptyDescription="Laporan divisi yang masih draft atau belum lengkap tidak ditampilkan di sini."
        />
      </Panel>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus laporan divisi?"
        description={
          deleteTarget
            ? `Laporan ${deleteTarget.orgName} periode ${year} (${deleteTarget.displayStatus}) akan dihapus sehingga divisi dapat mengajukan ulang.`
            : ''
        }
        confirmLabel="Ya, Hapus Laporan"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await deleteReport(deleteTarget.id)
            toast.success(`Laporan ${deleteTarget.orgName} berhasil dihapus`)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus laporan')
          } finally {
            setDeleteTarget(null)
          }
        }}
      />
    </div>
  )
}

export function ReviewDetailView({ id }: { id: string }) {
  const { ready, reports, orgs, risks, rtps, monitoring, attachments, contexts, reviewReport, updateReportReview } = useStore()
  const orgName = useOrgName()

  const persistedReport = reports.find((r) => r.id === id)
  const fallbackMatch = !persistedReport ? id.match(/^rep-(.+)-(\d{4})$/) : null
  const orgId = persistedReport?.orgId ?? fallbackMatch?.[1] ?? ''
  const year = persistedReport?.year ?? (fallbackMatch ? Number(fallbackMatch[2]) : 2026)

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
    unitAttachmentsCount: unitAttachments.length,
  })

  const handledRisks = unitRisks.filter((r) => unitRtps.some((t) => t.riskId === r.id) || r.evaluation?.decision === 'Perlu Perlakuan')
  const occurredHandledCount = handledRisks.filter((r) => (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0) > 0).length
  const effectivenessPct =
    handledRisks.length > 0 ? Math.round(((handledRisks.length - occurredHandledCount) / handledRisks.length) * 100) : 100
  const totalOccurrences = unitRisks.reduce((acc, r) => acc + (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0), 0)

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
                  <Button variant="secondary" onClick={() => { setActionNote(''); setActionModal({ action: 'mulai', title: 'Mulai Pemeriksaan', requireNote: false }) }}>
                    <Play /> Mulai Periksa
                  </Button>
                )}
                {canRevise && (
                  <Button variant="secondary" onClick={() => { setActionNote(''); setActionModal({ action: 'revisi', title: 'Minta Revisi', requireNote: true }) }}>
                    <RotateCcw /> Minta Revisi
                  </Button>
                )}
                {canApprove && (
                  <Button className="bg-risk-r text-white hover:bg-risk-r/90" onClick={() => { setActionNote(''); setActionModal({ action: 'setujui', title: 'Setujui Laporan', requireNote: false }) }}>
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
        <StatCard label="Total RTP" value={unitRtps.length} icon={ShieldCheck} />
        <StatCard tone="sr" label="Efektivitas Penanganan" value={`${effectivenessPct}%`} icon={TrendingUp} />
        <StatCard label="Kejadian Risiko" value={totalOccurrences} hint="S1 + S2" icon={Activity} />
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
                        <span className="font-medium leading-relaxed text-foreground">{item.label}</span>
                      </label>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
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
                            <Link href={`/admin/risk-register/${r.id}`} className="font-mono font-semibold text-brand hover:underline">{r.number}</Link>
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
                          <div><span className="text-[10px] font-semibold uppercase text-muted-foreground">Sasaran / Proses Bisnis</span><p>{r.businessProcess || r.objective}</p></div>
                          <div><span className="text-[10px] font-semibold uppercase text-muted-foreground">Unit / Bagian</span><p>{r.owner || divisionName}</p></div>
                          <div><span className="text-[10px] font-semibold uppercase text-muted-foreground">Sebab {r.rca?.rootCause ? '& RCA' : ''}</span><p>{r.cause}{r.rca?.rootCause ? ` (RCA: ${r.rca.rootCause})` : ''}</p></div>
                          <div><span className="text-[10px] font-semibold uppercase text-muted-foreground">Dampak (Pihak Terkena)</span><p>{r.impactDesc}{r.stakeholders ? ` · Pihak: ${r.stakeholders}` : ''}</p></div>
                          {(fraud || r.fraudScenario) && (
                            <div className="rounded border border-lvl-st/25 bg-lvl-st/5 p-2 md:col-span-2">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-lvl-st"><ShieldAlert className="size-3" /> Skenario Fraud</span>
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
                    const primaryRtp = unitRtps.find((t) => t.riskId === r.id && t.status !== 'Dibatalkan') ?? unitRtps.find((t) => t.riskId === r.id)
                    const latestMon = primaryRtp ? unitMonitoring.find((m) => m.rtpId === primaryRtp.id) : undefined
                    const effectiveStatus = primaryRtp ? (isOverdue(primaryRtp.endDate, primaryRtp.status) ? 'Terlambat' : primaryRtp.status) : null
                    const s1 = r.occurrence?.semester1 ?? 0
                    const s2 = r.occurrence?.semester2 ?? 0
                    return (
                      <div key={r.id} className="rounded-xl border bg-background p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex size-6 items-center justify-center rounded bg-brand/10 font-bold tabular-nums text-brand">{idx + 1}</span>
                            <span className="font-mono font-semibold text-brand">{r.number}</span>
                            <span className="font-semibold text-foreground">{r.event}</span>
                          </div>
                          {effectiveStatus && <RtpStatusBadge status={effectiveStatus} />}
                        </div>

                        <div className="mt-3 grid gap-3 lg:grid-cols-3">
                          <div className="rounded-lg bg-muted/35 p-3">
                            <span className="text-[10px] font-semibold uppercase text-brand">Rencana Tindak Pengendalian (RTP)</span>
                            {primaryRtp ? (
                              <div className="mt-1.5 flex flex-col gap-1">
                                <span className="font-semibold">{primaryRtp.strategy}</span>
                                <p>{primaryRtp.description}</p>
                                <span className="text-muted-foreground">Output: {primaryRtp.outputIndicator}</span>
                                <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock className="size-3" /> Jadwal: <strong>{formatRtpMonths(primaryRtp.target, primaryRtp.startDate, primaryRtp.endDate)}</strong></span>
                                <span className="inline-flex items-center gap-1 text-muted-foreground"><Building2 className="size-3" /> PIC: {primaryRtp.pic}</span>
                              </div>
                            ) : (
                              <p className="mt-1.5 italic text-muted-foreground">Belum ada RTP</p>
                            )}
                          </div>

                          <div className="rounded-lg bg-muted/35 p-3">
                            <span className="text-[10px] font-semibold uppercase text-brand">Realisasi &amp; Kendala Monitoring</span>
                            <div className="mt-1.5 flex flex-col gap-1">
                              <p><span className="font-semibold">Realisasi:</span> {latestMon?.actualResult || 'Belum ada realisasi'}</p>
                              <p><span className="font-semibold">Waktu Realisasi:</span> {latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'}</p>
                              <p><span className="font-semibold">Kendala:</span> {latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'}</p>
                              <p><span className="font-semibold">Efektivitas:</span> {latestMon?.effectiveness ?? 'Belum Dinilai'}</p>
                            </div>
                          </div>

                          <div className="flex flex-col justify-between gap-2 rounded-lg border bg-risk-r/5 p-3">
                            <div>
                              <span className="text-[10px] font-semibold uppercase text-risk-r">Treated Risk &amp; Keterjadian</span>
                              <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-muted-foreground">Treated Risk:</span>
                                {r.treated ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="font-mono font-semibold">P{r.treated.likelihood}×D{r.treated.impact}</span>
                                    <RiskLevelBadge level={r.treated.level} score={r.treated.score} />
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">#N/A</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between border-t pt-2">
                              <span className="text-muted-foreground">Kejadian (S1 / S2 / Total):</span>
                              <span className="font-bold tabular-nums">{s1} / {s2} / <span className={s1 + s2 > 0 ? 'text-risk-st' : 'text-risk-r'}>{s1 + s2}</span></span>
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
            <Button disabled={busy} onClick={runAction}>
              {busy ? <Loader2 className="animate-spin" /> : null} Konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
