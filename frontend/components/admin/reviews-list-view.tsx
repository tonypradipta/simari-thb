'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ClipboardCheck, Eye, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { activeRtps, formatEffectiveness, handlingEffectiveness } from '@/components/report/division-report-data'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Input } from '@/components/ui/input'
import { DataTable, type Column } from '@/components/shared/data-table'
import { PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { evaluateUnitChecklist } from '@/components/report/unit-checklist'
import { formatDateTime } from '@/lib/format'
import { isFraud } from '@/lib/risk-engine'
import { descendantIds, useStore } from '@/lib/store'
import type { ReportStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ReviewDisplayStatus, toReviewDisplayStatus, ReviewStatusBadge, isApprovedReport, REVIEW_STATUS_FILTERS } from '@/components/admin/review-status'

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
  effectivenessPct: number | null
  fraudCount: number
  hasPersistedReport: boolean
}

export function ReviewsListView() {
  const { ready, orgs, risks, rtps, monitoring, attachments, contexts, reports, settings, year, deleteReport } = useStore()
  const router = useRouter()

  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deleteTarget, setDeleteTarget] = useState<ReviewRow | null>(null)

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit), [orgs])

  const submittedRows: ReviewRow[] = useMemo(() => {
    return reportingUnits
      .map((org): ReviewRow | null => {
        const rep = reports.find((r) => r.orgId === org.id && r.year === year)
        const scope = descendantIds(orgs, org.id)
        const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === year && r.status !== 'arsip')
        const unitRiskIds = new Set(unitRisks.map((r) => r.id))
        const unitRtps = rtps.filter((t) => unitRiskIds.has(t.riskId))
        const unitRtpIds = new Set(unitRtps.map((t) => t.id))
        const unitMonitoring = monitoring.filter((m) => unitRtpIds.has(m.rtpId))
        const unitAttachments = attachments.filter((a) => unitRiskIds.has(a.riskId))
        const unitContext = contexts.find((c) => c.orgId === org.id && c.year === year)

        const autoChecks = evaluateUnitChecklist({
          context: unitContext,
          unitRisks,
          unitRtps,
          unitMonitoring,
          unitAttachments,
          treatedEnabled: settings.treatedAssessmentEnabled,
        })
        const checklistDone = autoChecks.filter((c) => c.ok).length
        const checklistTotal = autoChecks.length
        const status: ReportStatus = rep?.status ?? 'Draft'

        // Semua laporan yang sudah diajukan harus tampil, walau datanya belum lengkap:
        // data divisinya sudah terkunci dan hanya admin yang bisa membukanya.
        if (!rep || status === 'Draft') {
          return null
        }

        const effectivenessPct = handlingEffectiveness(unitRisks, unitRtps)

        const fraudCount = unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator)).length
        return {
          id: rep.id,
          orgId: org.id,
          orgName: org.name,
          status,
          displayStatus: toReviewDisplayStatus(status),
          submittedAt: rep.submittedAt,
          riskCount: unitRisks.length,
          rtpCount: activeRtps(unitRtps).length,
          checklistDone,
          checklistTotal,
          effectivenessPct,
          fraudCount,
          hasPersistedReport: true,
        }
      })
      .filter((r): r is ReviewRow => r !== null)
  }, [reportingUnits, reports, orgs, risks, rtps, monitoring, attachments, contexts, settings.treatedAssessmentEnabled, year])

  const rows: ReviewRow[] = useMemo(() => {
    const query = q.trim().toLowerCase()
    return submittedRows.filter((r) => {
      if (statusFilter !== 'all' && r.displayStatus !== statusFilter) return false
      if (query && !r.orgName.toLowerCase().includes(query)) return false
      return true
    })
  }, [submittedRows, q, statusFilter])

  if (!ready) return null

  const waitingCount = submittedRows.filter((r) => r.displayStatus === 'Belum Diperiksa').length
  const inReviewCount = submittedRows.filter((r) => r.displayStatus === 'Dalam Pemeriksaan').length
  const revisionCount = submittedRows.filter((r) => r.displayStatus === 'Perlu Revisi').length
  const approvedCount = submittedRows.filter((r) => r.displayStatus === 'Disetujui').length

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
          <span className={cn('font-semibold tabular-nums', r.checklistDone === r.checklistTotal ? 'text-risk-r' : 'text-risk-t')}>
            {r.checklistDone}/{r.checklistTotal} syarat
          </span>
          <span className="text-[11px] text-muted-foreground">· Efektivitas {formatEffectiveness(r.effectivenessPct)}</span>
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
          {['Belum Diperiksa', 'Dalam Pemeriksaan'].includes(r.displayStatus) ? (
            <Button
              size="sm"
              variant="action"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/admin/pemeriksaan/${r.id}`)
              }}
            >
              <Eye /> {r.displayStatus === 'Dalam Pemeriksaan' ? 'Lanjutkan' : 'Periksa'}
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
        description={`Tinjau laporan divisi yang sudah diajukan – Periode ${year}`}
      />

      <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard tone="brand" label="Laporan Masuk" value={submittedRows.length} icon={ClipboardCheck} />
        <StatCard label="Belum Diperiksa" value={waitingCount} />
        <StatCard label="Dalam Pemeriksaan" value={inReviewCount} />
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
          emptyTitle="Belum ada laporan yang diajukan"
          emptyDescription="Laporan divisi yang masih draft tidak ditampilkan di sini."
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
