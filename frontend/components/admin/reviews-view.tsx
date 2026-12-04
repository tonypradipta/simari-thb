'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  History,
  Loader2,
  Lock,
  LockOpen,
  Play,
  RotateCcw,
  Save,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FraudBadge, ReportStatusBadge, RiskLevelBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, InfoRow, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDateTime } from '@/lib/format'
import { isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore, type ReviewAction } from '@/lib/store'
import type { ReportStatus, UnitReport } from '@/lib/types'

const CHECKLIST_ITEMS = [
  'Konteks manajemen risiko lengkap',
  'Pernyataan risiko terstruktur (peristiwa, penyebab, dampak)',
  'Penilaian inheren & residual menggunakan matriks resmi',
  'Evaluasi dan keputusan perlakuan terisi',
  'RTP tersedia untuk risiko yang memerlukan perlakuan',
  'Risiko fraud memiliki mitigasi',
  'Bukti pendukung monitoring dilampirkan',
]

const ALL_REPORT_STATUSES: ReportStatus[] = [
  'Draft',
  'Diajukan',
  'Dalam Pemeriksaan',
  'Perlu Revisi',
  'Diajukan Ulang',
  'Disetujui',
  'Dikunci',
  'Dikonsolidasikan',
]

interface ReviewRow {
  id: string
  orgId: string
  orgName: string
  status: ReportStatus
  submittedAt?: string
  riskCount: number
  fraudCount: number
  hasPersistedReport: boolean
}

export function ReviewsListView() {
  const { ready, orgs, risks, reports, year } = useStore()
  const router = useRouter()

  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit), [orgs])

  const rows: ReviewRow[] = useMemo(() => {
    const query = q.trim().toLowerCase()
    return reportingUnits
      .map((org) => {
        const rep = reports.find((r) => r.orgId === org.id && r.year === year)
        const scope = descendantIds(orgs, org.id)
        const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === year && r.status !== 'arsip')
        const fraudCount = unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator)).length
        return {
          id: rep?.id ?? `rep-${org.id}-${year}`,
          orgId: org.id,
          orgName: org.name,
          status: rep?.status ?? 'Draft',
          submittedAt: rep?.submittedAt,
          riskCount: unitRisks.length,
          fraudCount,
          hasPersistedReport: !!rep,
        }
      })
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false
        if (query && !r.orgName.toLowerCase().includes(query)) return false
        return true
      })
  }, [reportingUnits, reports, orgs, risks, year, q, statusFilter])

  if (!ready) return null

  const waitingCount = rows.filter((r) => ['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'].includes(r.status)).length
  const revisionCount = rows.filter((r) => r.status === 'Perlu Revisi').length
  const approvedCount = rows.filter((r) => ['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(r.status)).length

  const columns: Column<ReviewRow>[] = [
    {
      key: 'unit',
      header: 'Divisi',
      sortValue: (r) => r.orgName,
      cell: (r) => <span className="font-medium text-foreground">{r.orgName}</span>,
    },
    {
      key: 'risks',
      header: 'Risiko',
      sortValue: (r) => r.riskCount,
      cell: (r) => (
        <div className="flex items-center gap-2 text-xs">
          <span className="tabular-nums font-medium">{r.riskCount} risiko</span>
          {r.fraudCount > 0 && <span className="text-[11px] text-risk-st">({r.fraudCount} fraud)</span>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status Laporan',
      sortValue: (r) => r.status,
      cell: (r) => <ReportStatusBadge status={r.status} />,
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
      headClassName: 'w-28 text-right',
      className: 'text-right',
      cell: (r) => (
        <Button
          size="sm"
          variant={['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'].includes(r.status) ? 'default' : 'outline'}
          onClick={(e) => {
            e.stopPropagation()
            router.push(`/admin/pemeriksaan/${r.id}`)
          }}
        >
          <Eye /> {['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'].includes(r.status) ? 'Periksa' : 'Detail'}
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pemeriksaan Laporan"
        description={`Tinjau, verifikasi checklist, setujui, minta revisi, atau kunci laporan divisi – Periode ${year}`}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Total Divisi Pelapor" value={reportingUnits.length} icon={ClipboardCheck} />
        <StatCard label="Menunggu Reviu" value={waitingCount} />
        <StatCard label="Perlu Revisi" value={revisionCount} />
        <StatCard label="Disetujui / Dikunci" value={approvedCount} />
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
            className="w-52"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[{ value: 'all', label: 'Semua status' }, ...ALL_REPORT_STATUSES]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          onRowClick={(r) => router.push(`/admin/pemeriksaan/${r.id}`)}
          emptyTitle="Tidak ada divisi pelapor"
          emptyDescription="Tambahkan divisi pelapor di Manajemen Organisasi atau ubah filter pencarian."
        />
      </Panel>
    </div>
  )
}

export function ReviewDetailView({ id }: { id: string }) {
  const { ready, reports, orgs, risks, rtps, contexts, reviewReport, updateReportReview } = useStore()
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

  const scope = descendantIds(orgs, report.orgId)
  const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === report.year && r.status !== 'arsip')
  const unitContext = contexts.find((c) => c.orgId === report.orgId && c.year === report.year)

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
      <div className="flex flex-col gap-4">
        <Link href="/admin/pemeriksaan" className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Pemeriksaan Laporan
        </Link>

        <div className="flex flex-col gap-4 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-sky">Pemeriksaan Laporan Periode {report.year}</span>
            <h1 className="text-xl font-semibold md:text-2xl">{orgName(report.orgId)}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <ReportStatusBadge status={report.status} />
              <span className="text-primary-foreground/80">
                {report.submittedAt ? `Diajukan ${formatDateTime(report.submittedAt)}` : 'Belum diajukan oleh divisi'}
              </span>
            </div>
          </div>

          {persistedReport && (
            <div className="flex flex-wrap gap-2">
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
            </div>
          )}
        </div>
      </div>

      {report.changedAfterReopen && (
        <p className="flex items-center gap-2 rounded-lg border border-risk-t/40 bg-risk-t/10 px-4 py-3 text-xs text-foreground">
          <AlertTriangle className="size-4 shrink-0 text-risk-t" />
          Laporan ini pernah dibuka kembali setelah disetujui/dikonsolidasi. Perubahan data sumber akan menandai batch konsolidasi terkait.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Checklist Verifikasi Pemeriksa" description={persistedReport ? 'Centang item yang telah sesuai' : 'Checklist aktif setelah divisi mengajukan laporan'} bodyClassName="p-0">
          <ul className="divide-y">
            {CHECKLIST_ITEMS.map((item) => (
              <li key={item} className="flex items-center gap-3 px-5 py-3 text-xs">
                <Checkbox
                  disabled={!persistedReport}
                  checked={!!report.checklist[item]}
                  onCheckedChange={(v) => toggleChecklist(item, !!v)}
                />
                <span className="font-medium text-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Catatan Pemeriksa & Konteks Divisi">
            <div className="flex flex-col gap-4">
              <InfoRow label="Konteks Manajemen Risiko">
                {unitContext ? `${unitContext.status === 'diajukan' ? 'Diajukan' : 'Draft'} – ${unitContext.strategicObjective || '-'}` : 'Belum diisi'}
              </InfoRow>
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

      <Panel title={`Daftar Risiko Divisi (${unitRisks.length})`} bodyClassName="p-0">
        <ul className="divide-y">
          {unitRisks.length === 0 && (
            <li className="px-5 py-8 text-center text-xs text-muted-foreground">Divisi belum mencatat risiko pada periode {report.year}.</li>
          )}
          {unitRisks.map((r) => {
            const cur = r.residual ?? r.inherent
            const rtpCount = rtps.filter((t) => t.riskId === r.id).length
            return (
              <li key={r.id}>
                <Link href={`/admin/risk-register/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-pale/70">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2 font-mono text-xs font-semibold text-brand">
                      {r.number}
                      {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
                    </span>
                    <span className="truncate text-[13px] font-medium text-foreground">{r.event}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{rtpCount} RTP</span>
                    <RiskLevelBadge level={cur?.level} score={cur?.score} />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </Panel>

      <Dialog open={!!actionModal} onOpenChange={(o) => !o && setActionModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{actionModal?.title}</DialogTitle>
            <DialogDescription>{orgName(report.orgId)} · Periode {report.year}</DialogDescription>
          </DialogHeader>
          <Field label={actionModal?.requireNote ? 'Catatan / alasan (wajib)' : 'Catatan (opsional)'} htmlFor="act-note" required={actionModal?.requireNote}>
            <Textarea id="act-note" rows={3} value={actionNote} onChange={(e) => setActionNote(e.target.value)} placeholder="Tuliskan catatan pemeriksaan atau arahan revisi..." />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setActionModal(null)}>Batal</Button>
            <Button disabled={busy} onClick={runAction}>
              {busy && <Loader2 className="animate-spin" />} Konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
