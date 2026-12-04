'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Download,
  Eye,
  FileUp,
  History,
  Loader2,
  Lock,
  Paperclip,
  Pencil,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { downloadCsv } from '@/lib/export'
import { TODAY, formatDate, formatDateTime, isOverdue, quarterOf, semesterOf } from '@/lib/format'
import { CATEGORY_SHORT, isFraud } from '@/lib/risk-engine'
import { descendantIds, uid, useOrgName, useStore } from '@/lib/store'
import type { MonitoringEntry, Risk, Rtp, RtpStatus } from '@/lib/types'

const RTP_STATUSES: RtpStatus[] = ['Belum Dimulai', 'Berjalan', 'Selesai', 'Terlambat', 'Dibatalkan']
const EFFECTIVENESS_OPTIONS: MonitoringEntry['effectiveness'][] = ['Efektif', 'Cukup Efektif', 'Kurang Efektif', 'Belum Dinilai']
const ALLOWED_FILES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

interface RtpRow {
  id: string
  rtp: Rtp
  risk: Risk
  latestMonitoring?: MonitoringEntry
  effectiveStatus: RtpStatus
}

interface MonitoringHistoryRow {
  id: string
  entry: MonitoringEntry
  rtp?: Rtp
  risk?: Risk
}

interface MonitoringFormState {
  rtp: Rtp
  risk: Risk
  reportDate: string
  actualDate: string
  status: RtpStatus
  effectiveness: MonitoringEntry['effectiveness']
  actualResult: string
  obstacles: string
  attachmentIds: string[]
}

export function MonitoringView({ mode }: { mode: 'unit' | 'company' }) {
  const {
    ready,
    user,
    year,
    orgs,
    risks,
    rtps,
    monitoring,
    attachments,
    settings,
    scopeOrgIds,
    isLocked,
    addMonitoring,
    uploadAttachment,
    saveOccurrence,
    logExport,
  } = useStore()
  const orgName = useOrgName()

  const [q, setQ] = useState('')
  const [unit, setUnit] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [term, setTerm] = useState('all')

  const [activeDialog, setActiveDialog] = useState<MonitoringFormState | null>(null)
  const [savingMon, setSavingMon] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [monError, setMonError] = useState('')

  const [occDialog, setOccDialog] = useState<{ risk: Risk; semester1: number; semester2: number } | null>(null)
  const [savingOcc, setSavingOcc] = useState(false)

  const reportingUnits = useMemo(
    () => orgs.filter((o) => o.isReportingUnit).map((o) => ({ value: o.id, label: o.name })),
    [orgs],
  )

  const activeScope = useMemo(
    () => (mode === 'company' && unit !== 'all' ? descendantIds(orgs, unit) : scopeOrgIds),
    [mode, unit, orgs, scopeOrgIds],
  )

  const scopedRisks = useMemo(
    () => risks.filter((r) => activeScope.includes(r.orgId) && r.year === year && r.status !== 'arsip'),
    [risks, activeScope, year],
  )

  const riskById = useMemo(() => new Map(scopedRisks.map((r) => [r.id, r])), [scopedRisks])

  const allScopedRtps = useMemo(() => rtps.filter((t) => riskById.has(t.riskId)), [rtps, riskById])

  const rtpRows: RtpRow[] = useMemo(() => {
    const query = q.trim().toLowerCase()
    return allScopedRtps
      .map((rtp) => {
        const risk = riskById.get(rtp.riskId)!
        const history = monitoring.filter((m) => m.rtpId === rtp.id)
        const latestMonitoring = history[0]
        const effectiveStatus: RtpStatus = isOverdue(rtp.endDate, rtp.status) ? 'Terlambat' : rtp.status
        return { id: rtp.id, rtp, risk, latestMonitoring, effectiveStatus }
      })
      .filter((row) => {
        if (statusFilter !== 'all' && row.effectiveStatus !== statusFilter) return false
        if (term !== 'all') {
          if (term.startsWith('s')) {
            const s = Number(term[1])
            if (semesterOf(row.rtp.startDate) !== s && semesterOf(row.rtp.endDate) !== s) return false
          } else {
            const qn = Number(term[1])
            if (!(quarterOf(row.rtp.startDate) <= qn && quarterOf(row.rtp.endDate) >= qn)) return false
          }
        }
        if (query) {
          const hay = [row.risk.number, row.risk.event, row.rtp.description, row.rtp.pic, row.rtp.strategy]
          if (!hay.some((v) => v.toLowerCase().includes(query))) return false
        }
        return true
      })
  }, [allScopedRtps, riskById, monitoring, statusFilter, term, q])

  const rtpById = useMemo(() => new Map(allScopedRtps.map((t) => [t.id, t])), [allScopedRtps])

  const historyRows: MonitoringHistoryRow[] = useMemo(() => {
    const query = q.trim().toLowerCase()
    return monitoring
      .filter((m) => rtpById.has(m.rtpId))
      .map((entry) => {
        const rtp = rtpById.get(entry.rtpId)
        const risk = rtp ? riskById.get(rtp.riskId) : undefined
        return { id: entry.id, entry, rtp, risk }
      })
      .filter((row) => {
        if (statusFilter !== 'all' && row.entry.status !== statusFilter) return false
        if (query) {
          const hay = [row.risk?.number ?? '', row.risk?.event ?? '', row.rtp?.description ?? '', row.entry.actualResult, row.entry.by]
          if (!hay.some((v) => v.toLowerCase().includes(query))) return false
        }
        return true
      })
  }, [monitoring, rtpById, riskById, statusFilter, q])

  if (!ready || !user) return null

  const locked = mode === 'unit' ? isLocked(user.orgId, year) : false
  const canEdit = mode === 'unit' && !locked
  const base = mode === 'company' ? '/admin' : '/unit'

  const overdueCount = allScopedRtps.filter((t) => t.status === 'Terlambat' || isOverdue(t.endDate, t.status)).length
  const runningCount = allScopedRtps.filter((t) => t.status === 'Berjalan' && !isOverdue(t.endDate, t.status)).length
  const doneCount = allScopedRtps.filter((t) => t.status === 'Selesai').length
  const totalOccurrences = scopedRisks.reduce((acc, r) => acc + (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0), 0)

  const openMonitoringDialog = (row: RtpRow) => {
    setMonError('')
    setActiveDialog({
      rtp: row.rtp,
      risk: row.risk,
      reportDate: TODAY,
      actualDate: row.rtp.status === 'Selesai' ? TODAY : '',
      status: row.rtp.status,
      effectiveness: row.latestMonitoring?.effectiveness ?? 'Belum Dinilai',
      actualResult: '',
      obstacles: '-',
      attachmentIds: [],
    })
  }

  const handleUploadInDialog = async (file: File | undefined) => {
    if (!file || !activeDialog) return
    if (!ALLOWED_FILES.includes(file.type)) {
      toast.error('Format tidak didukung. Gunakan PDF, PNG, JPG, XLSX, atau DOCX.')
      return
    }
    if (file.size > settings.maxUploadMb * 1024 * 1024) {
      toast.error(`Ukuran maksimum ${settings.maxUploadMb} MB`)
      return
    }
    setUploadingFile(true)
    try {
      const att = await uploadAttachment(file, activeDialog.risk.id, activeDialog.rtp.id, 'Bukti monitoring pengendalian')
      setActiveDialog((prev) => (prev ? { ...prev, attachmentIds: [...prev.attachmentIds, att.id] } : prev))
      toast.success(`${file.name} diunggah dan ditautkan`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah bukti')
    } finally {
      setUploadingFile(false)
    }
  }

  const submitMonitoring = async () => {
    if (!activeDialog) return
    if (!activeDialog.actualResult.trim()) {
      setMonError('Hasil realisasi / progres pelaksanaan wajib diisi.')
      return
    }
    if (activeDialog.status === 'Selesai' && !activeDialog.actualDate) {
      setMonError('Tanggal realisasi wajib diisi ketika status Selesai.')
      return
    }
    setSavingMon(true)
    setMonError('')
    try {
      await addMonitoring({
        id: uid('mon'),
        rtpId: activeDialog.rtp.id,
        reportDate: activeDialog.reportDate,
        actualDate: activeDialog.actualDate,
        actualResult: activeDialog.actualResult.trim(),
        status: activeDialog.status,
        obstacles: activeDialog.obstacles.trim() || '-',
        effectiveness: activeDialog.effectiveness,
        attachmentIds: activeDialog.attachmentIds,
        by: user.name,
      })
      toast.success('Catatan monitoring pengendalian disimpan')
      setActiveDialog(null)
    } catch (err) {
      setMonError(err instanceof Error ? err.message : 'Gagal menyimpan catatan monitoring')
    } finally {
      setSavingMon(false)
    }
  }

  const submitOccurrence = async () => {
    if (!occDialog) return
    setSavingOcc(true)
    try {
      await saveOccurrence(occDialog.risk.id, {
        semester1: Math.max(0, occDialog.semester1),
        semester2: Math.max(0, occDialog.semester2),
      })
      toast.success(`Kejadian risiko ${occDialog.risk.number} diperbarui`)
      setOccDialog(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui kejadian risiko')
    } finally {
      setSavingOcc(false)
    }
  }

  const exportCsv = () => {
    downloadCsv(
      `monitoring-pengendalian-${year}.csv`,
      ['No. Risiko', 'Divisi', 'Peristiwa Risiko', 'Uraian RTP', 'PIC', 'Target Selesai', 'Status RTP', 'Pelaporan Terakhir', 'Efektivitas', 'Realisasi Terakhir'],
      rtpRows.map((row) => [
        row.risk.number,
        orgName(row.risk.orgId),
        row.risk.event,
        row.rtp.description,
        row.rtp.pic,
        row.rtp.endDate,
        row.effectiveStatus,
        row.latestMonitoring?.reportDate ?? '-',
        row.latestMonitoring?.effectiveness ?? '-',
        row.latestMonitoring?.actualResult ?? '-',
      ]),
    )
    logExport(`Monitoring Pengendalian ${year} (${rtpRows.length} RTP)`)
    toast.success('Laporan monitoring diekspor ke CSV')
  }

  const rtpColumns: Column<RtpRow>[] = [
    {
      key: 'risk',
      header: 'Risiko & Divisi',
      sortValue: (row) => row.risk.number,
      cell: (row) => (
        <div className="flex max-w-xs flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href={`${base}/risk-register/${row.risk.id}`} className="font-mono text-xs font-semibold text-brand hover:underline" onClick={(e) => e.stopPropagation()}>
              {row.risk.number}
            </Link>
            {isFraud(row.risk.category, row.risk.fraudIndicator) && <FraudBadge />}
          </div>
          <span className="line-clamp-2 text-xs text-muted-foreground">{row.risk.event}</span>
          {mode === 'company' && <span className="text-[11px] text-subtle">{orgName(row.risk.orgId)}</span>}
        </div>
      ),
    },
    {
      key: 'rtp',
      header: 'Rencana Perlakuan (RTP)',
      sortValue: (row) => row.rtp.description,
      cell: (row) => (
        <div className="flex max-w-sm flex-col gap-1">
          <span className="font-medium leading-snug">{row.rtp.description}</span>
          <span className="text-[11px] text-muted-foreground">
            {row.rtp.strategy} · PIC {row.rtp.pic}
          </span>
        </div>
      ),
    },
    {
      key: 'schedule',
      header: 'Jadwal Target',
      sortValue: (row) => row.rtp.endDate,
      className: 'whitespace-nowrap text-xs text-muted-foreground',
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span>{formatDate(row.rtp.startDate)}</span>
          <span>s/d {formatDate(row.rtp.endDate)}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.effectiveStatus,
      cell: (row) => <RtpStatusBadge status={row.effectiveStatus} />,
    },
    {
      key: 'latest',
      header: 'Monitoring Terakhir',
      sortValue: (row) => row.latestMonitoring?.reportDate ?? '',
      cell: (row) =>
        row.latestMonitoring ? (
          <div className="flex max-w-xs flex-col gap-0.5 text-xs">
            <span className="font-medium text-foreground">{formatDate(row.latestMonitoring.reportDate)} · {row.latestMonitoring.effectiveness}</span>
            <span className="line-clamp-2 text-[11px] text-muted-foreground">{row.latestMonitoring.actualResult}</span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Belum ada pelaporan</span>
        ),
    },
    {
      key: 'action',
      header: '',
      headClassName: 'w-32 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (row) => (
        <Button
          size="sm"
          variant={canEdit ? 'outline' : 'ghost'}
          onClick={(e) => {
            e.stopPropagation()
            openMonitoringDialog(row)
          }}
        >
          {canEdit ? <><ClipboardPlus /> Pantau</> : <><Eye /> Riwayat</>}
        </Button>
      ),
    },
  ]

  const historyColumns: Column<MonitoringHistoryRow>[] = [
    {
      key: 'date',
      header: 'Tanggal Lapor',
      sortValue: (r) => r.entry.reportDate,
      className: 'whitespace-nowrap text-xs',
      cell: (r) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{formatDate(r.entry.reportDate)}</span>
          {r.entry.actualDate && <span className="text-[11px] text-muted-foreground">Realisasi: {formatDate(r.entry.actualDate)}</span>}
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Risiko & RTP',
      sortValue: (r) => r.risk?.number ?? '',
      cell: (r) => (
        <div className="flex max-w-xs flex-col gap-0.5">
          <span className="font-mono text-xs font-semibold text-brand">{r.risk?.number ?? '-'}</span>
          <span className="line-clamp-2 text-xs text-foreground">{r.rtp?.description ?? r.entry.rtpId}</span>
        </div>
      ),
    },
    {
      key: 'result',
      header: 'Realisasi & Kendala',
      cell: (r) => (
        <div className="flex max-w-md flex-col gap-1 text-xs">
          <span className="leading-relaxed text-foreground">{r.entry.actualResult}</span>
          {r.entry.obstacles && r.entry.obstacles !== '-' && (
            <span className="text-[11px] text-muted-foreground">Kendala: {r.entry.obstacles}</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Efektivitas',
      sortValue: (r) => r.entry.status,
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <RtpStatusBadge status={r.entry.status} />
          <span className="text-[11px] text-muted-foreground">{r.entry.effectiveness}</span>
        </div>
      ),
    },
    {
      key: 'meta',
      header: 'Pelapor & Bukti',
      className: 'text-xs text-muted-foreground',
      cell: (r) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-foreground">{r.entry.by}</span>
          <span className="inline-flex items-center gap-1 text-[11px]">
            <Paperclip className="size-3" aria-hidden /> {r.entry.attachmentIds.length} lampiran
          </span>
        </div>
      ),
    },
  ]

  const occurrenceColumns: Column<Risk>[] = [
    {
      key: 'no',
      header: 'No. Risiko',
      sortValue: (r) => r.number,
      className: 'whitespace-nowrap',
      cell: (r) => <span className="font-mono text-xs font-semibold text-brand">{r.number}</span>,
    },
    {
      key: 'event',
      header: 'Peristiwa Risiko',
      sortValue: (r) => r.event,
      cell: (r) => (
        <div className="flex max-w-md flex-col gap-1">
          <span className="font-medium leading-snug">{r.event}</span>
          <span className="text-[11px] text-muted-foreground">
            {CATEGORY_SHORT[r.category]}
            {mode === 'company' ? ` · ${orgName(r.orgId)}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'level',
      header: 'Tingkat Terkini',
      sortValue: (r) => (r.residual ?? r.inherent)?.score ?? 0,
      cell: (r) => {
        const current = r.residual ?? r.inherent
        return <RiskLevelBadge level={current?.level} score={current?.score} />
      },
    },
    {
      key: 's1',
      header: 'Semester I',
      sortValue: (r) => r.occurrence?.semester1 ?? 0,
      className: 'tabular-nums',
      cell: (r) => `${r.occurrence?.semester1 ?? 0} kali`,
    },
    {
      key: 's2',
      header: 'Semester II',
      sortValue: (r) => r.occurrence?.semester2 ?? 0,
      className: 'tabular-nums',
      cell: (r) => `${r.occurrence?.semester2 ?? 0} kali`,
    },
    {
      key: 'total',
      header: 'Total',
      sortValue: (r) => (r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0),
      className: 'font-semibold tabular-nums',
      cell: (r) => `${(r.occurrence?.semester1 ?? 0) + (r.occurrence?.semester2 ?? 0)} kali`,
    },
    ...(canEdit
      ? [
          {
            key: 'edit',
            header: '',
            headClassName: 'w-24 text-right',
            className: 'text-right',
            cell: (r: Risk) => (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation()
                  setOccDialog({
                    risk: r,
                    semester1: r.occurrence?.semester1 ?? 0,
                    semester2: r.occurrence?.semester2 ?? 0,
                  })
                }}
              >
                <Pencil /> Ubah
              </Button>
            ),
          } satisfies Column<Risk>,
        ]
      : []),
  ]

  const dialogHistory = activeDialog ? monitoring.filter((m) => m.rtpId === activeDialog.rtp.id) : []
  const dialogAttachments = activeDialog ? attachments.filter((a) => a.riskId === activeDialog.risk.id) : []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Monitoring Pengendalian"
        description={
          mode === 'company'
            ? `Pemantauan pelaksanaan RTP dan kejadian risiko seluruh divisi – Periode ${year}`
            : `Pantau realisasi rencana perlakuan risiko (RTP), efektivitas pengendalian, dan kejadian risiko – Periode ${year}`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Ekspor CSV
            </Button>
            {mode === 'unit' && (
              <Button render={<Link href="/unit/rtp" />} className="bg-brand-gradient">
                <ShieldCheck /> Kelola RTP
              </Button>
            )}
          </div>
        }
      />

      {locked && (
        <p className="flex items-center gap-2 rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          <Lock className="size-4 shrink-0" aria-hidden />
          Laporan divisi periode {year} telah disetujui/dikunci. Data monitoring hanya dapat dibaca.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard tone="brand" label="Total RTP" value={allScopedRtps.length} icon={ShieldCheck} />
        <StatCard label="RTP Berjalan" value={runningCount} icon={Activity} />
        <StatCard label="RTP Selesai" value={doneCount} icon={CheckCircle2} />
        <StatCard label="RTP Terlambat" value={overdueCount} icon={AlertTriangle} />
        <StatCard label="Catatan Monitoring" value={historyRows.length} icon={History} />
        <StatCard label="Kejadian Risiko" value={totalOccurrences} hint="Akumulasi S1 & S2" />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nomor risiko, peristiwa, uraian RTP, atau PIC..."
              className="pl-9"
              aria-label="Cari monitoring"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {mode === 'company' && (
              <SimpleSelect
                ariaLabel="Filter divisi"
                className="w-48"
                value={unit}
                onChange={setUnit}
                options={[{ value: 'all', label: 'Semua divisi' }, ...reportingUnits]}
              />
            )}
            <SimpleSelect
              ariaLabel="Filter status RTP"
              className="w-44"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[{ value: 'all', label: 'Semua status' }, ...RTP_STATUSES]}
            />
            <SimpleSelect
              ariaLabel="Filter semester atau triwulan"
              className="w-40"
              value={term}
              onChange={setTerm}
              options={[
                { value: 'all', label: 'Sepanjang tahun' },
                { value: 's1', label: 'Semester I' },
                { value: 's2', label: 'Semester II' },
                { value: 'q1', label: 'Triwulan I' },
                { value: 'q2', label: 'Triwulan II' },
                { value: 'q3', label: 'Triwulan III' },
                { value: 'q4', label: 'Triwulan IV' },
              ]}
            />
          </div>
        </div>

        <Tabs defaultValue="rtp" className="gap-0">
          <div className="border-b px-4 pt-2">
            <TabsList>
              <TabsTrigger value="rtp">Pemantauan RTP ({rtpRows.length})</TabsTrigger>
              <TabsTrigger value="history">Riwayat Pelaporan ({historyRows.length})</TabsTrigger>
              <TabsTrigger value="occurrence">Kejadian Risiko ({scopedRisks.length})</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="rtp" className="m-0">
            <DataTable
              columns={rtpColumns}
              rows={rtpRows}
              onRowClick={openMonitoringDialog}
              emptyTitle="Belum ada RTP untuk dipantau"
              emptyDescription={
                mode === 'unit'
                  ? 'Tambahkan Rencana Perlakuan Risiko (RTP) terlebih dahulu pada menu Rencana Perlakuan Risiko atau detail Risk Register.'
                  : 'Belum ada RTP yang sesuai dengan filter pada periode ini.'
              }
            />
          </TabsContent>

          <TabsContent value="history" className="m-0">
            <DataTable
              columns={historyColumns}
              rows={historyRows}
              emptyTitle="Belum ada riwayat pelaporan monitoring"
              emptyDescription="Catat progres pelaksanaan RTP melalui tab Pemantauan RTP."
            />
          </TabsContent>

          <TabsContent value="occurrence" className="m-0">
            <DataTable
              columns={occurrenceColumns}
              rows={scopedRisks}
              emptyTitle="Belum ada risiko pada periode ini"
              emptyDescription="Tambahkan risiko di Risk Register untuk mencatat frekuensi kejadian."
            />
          </TabsContent>
        </Tabs>
      </Panel>

      {/* Monitoring RTP Dialog */}
      <Dialog open={!!activeDialog} onOpenChange={(o) => !o && setActiveDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{canEdit ? 'Catat Monitoring Pengendalian' : 'Riwayat Monitoring RTP'}</DialogTitle>
            <DialogDescription>
              {activeDialog?.risk.number} · {activeDialog?.rtp.description}
            </DialogDescription>
          </DialogHeader>

          {activeDialog && (
            <div className="flex flex-col gap-5">
              <div className="grid gap-2 rounded-lg bg-muted/60 p-3.5 text-xs md:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Strategi: </span>
                  <span className="font-medium">{activeDialog.rtp.strategy}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">PIC: </span>
                  <span className="font-medium">{activeDialog.rtp.pic}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Indikator output: </span>
                  <span className="font-medium">{activeDialog.rtp.outputIndicator}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Target selesai: </span>
                  <span className="font-medium">{formatDate(activeDialog.rtp.endDate)}</span>
                </div>
              </div>

              {canEdit && (
                <div className="grid gap-4 rounded-xl border p-4 md:grid-cols-2">
                  <Field label="Tanggal pelaporan" htmlFor="mon-rdate" required>
                    <Input
                      id="mon-rdate"
                      type="date"
                      value={activeDialog.reportDate}
                      onChange={(e) => setActiveDialog({ ...activeDialog, reportDate: e.target.value })}
                    />
                  </Field>
                  <Field label="Status pelaksanaan RTP" htmlFor="mon-status" required>
                    <SimpleSelect
                      id="mon-status"
                      value={activeDialog.status}
                      onChange={(v) => setActiveDialog({ ...activeDialog, status: v as RtpStatus })}
                      options={RTP_STATUSES}
                    />
                  </Field>
                  <Field label="Tanggal realisasi selesai" htmlFor="mon-adate" hint="Isi bila kegiatan telah selesai">
                    <Input
                      id="mon-adate"
                      type="date"
                      value={activeDialog.actualDate}
                      onChange={(e) => setActiveDialog({ ...activeDialog, actualDate: e.target.value })}
                    />
                  </Field>
                  <Field label="Efektivitas pengendalian" htmlFor="mon-eff" required>
                    <SimpleSelect
                      id="mon-eff"
                      value={activeDialog.effectiveness}
                      onChange={(v) =>
                        setActiveDialog({ ...activeDialog, effectiveness: v as MonitoringEntry['effectiveness'] })
                      }
                      options={EFFECTIVENESS_OPTIONS}
                    />
                  </Field>
                  <Field label="Hasil realisasi / progres" htmlFor="mon-res" required className="md:col-span-2">
                    <Textarea
                      id="mon-res"
                      rows={3}
                      value={activeDialog.actualResult}
                      onChange={(e) => setActiveDialog({ ...activeDialog, actualResult: e.target.value })}
                      placeholder="Uraikan capaian progres, realisasi output, dan hasil pengendalian"
                    />
                  </Field>
                  <Field label="Kendala & tindak lanjut" htmlFor="mon-obs" className="md:col-span-2">
                    <Textarea
                      id="mon-obs"
                      rows={2}
                      value={activeDialog.obstacles}
                      onChange={(e) => setActiveDialog({ ...activeDialog, obstacles: e.target.value })}
                      placeholder="Isi '-' bila tidak ada kendala"
                    />
                  </Field>

                  <div className="flex flex-col gap-2 md:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">Bukti pendukung</span>
                      <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-3 text-xs font-medium hover:bg-accent">
                        {uploadingFile ? <Loader2 className="size-3.5 animate-spin" /> : <FileUp className="size-3.5" />}
                        Unggah bukti baru
                        <input
                          type="file"
                          className="sr-only"
                          disabled={uploadingFile}
                          accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx"
                          onChange={(e) => {
                            handleUploadInDialog(e.target.files?.[0])
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>
                    {dialogAttachments.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">Belum ada lampiran pada risiko ini. Anda dapat mengunggah bukti baru di atas.</p>
                    ) : (
                      <div className="flex max-h-32 flex-col gap-1.5 overflow-y-auto rounded-lg border p-2.5">
                        {dialogAttachments.map((att) => {
                          const checked = activeDialog.attachmentIds.includes(att.id)
                          return (
                            <label key={att.id} className="flex cursor-pointer items-center gap-2 text-xs">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(v) =>
                                  setActiveDialog((prev) => {
                                    if (!prev) return prev
                                    const nextIds = v
                                      ? [...prev.attachmentIds, att.id]
                                      : prev.attachmentIds.filter((x) => x !== att.id)
                                    return { ...prev, attachmentIds: nextIds }
                                  })
                                }
                              />
                              <span className="truncate font-medium">{att.name}</span>
                              <span className="truncate text-[11px] text-muted-foreground">({att.description})</span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {monError && (
                    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">
                      {monError}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Riwayat Catatan ({dialogHistory.length})
                </h3>
                {dialogHistory.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                    Belum ada catatan monitoring untuk RTP ini.
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {dialogHistory.map((m) => (
                      <li key={m.id} className="flex flex-col gap-1.5 px-4 py-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <RtpStatusBadge status={m.status} />
                          <span className="font-medium">{formatDate(m.reportDate)}</span>
                          <span className="text-muted-foreground">· {m.effectiveness} · {m.by}</span>
                        </div>
                        <p className="leading-relaxed text-foreground">{m.actualResult}</p>
                        {m.obstacles && m.obstacles !== '-' && (
                          <p className="text-muted-foreground">Kendala: {m.obstacles}</p>
                        )}
                        {m.attachmentIds.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {m.attachmentIds.map((attId) => {
                              const att = attachments.find((a) => a.id === attId)
                              if (!att) return null
                              return att.url ? (
                                <a
                                  key={att.id}
                                  href={att.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-accent px-2 py-0.5 text-[11px] font-medium text-brand hover:underline"
                                >
                                  <Paperclip className="size-3" /> {att.name}
                                </a>
                              ) : (
                                <span key={att.id} className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[11px]">
                                  <Paperclip className="size-3" /> {att.name}
                                </span>
                              )
                            })}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setActiveDialog(null)}>
              {canEdit ? 'Batal' : 'Tutup'}
            </Button>
            {canEdit && (
              <Button disabled={savingMon} onClick={submitMonitoring}>
                {savingMon ? <Loader2 className="animate-spin" /> : <Save />} Simpan monitoring
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Risk Occurrence Dialog */}
      <Dialog open={!!occDialog} onOpenChange={(o) => !o && setOccDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Realisasi Kejadian Risiko</DialogTitle>
            <DialogDescription>
              {occDialog?.risk.number} · {occDialog?.risk.event}
            </DialogDescription>
          </DialogHeader>
          {occDialog && (
            <div className="grid gap-4 py-1 sm:grid-cols-2">
              <Field label="Kejadian Semester I" htmlFor="occ-s1">
                <Input
                  id="occ-s1"
                  type="number"
                  min={0}
                  value={occDialog.semester1}
                  onChange={(e) => setOccDialog({ ...occDialog, semester1: Math.max(0, Number(e.target.value)) })}
                />
              </Field>
              <Field label="Kejadian Semester II" htmlFor="occ-s2">
                <Input
                  id="occ-s2"
                  type="number"
                  min={0}
                  value={occDialog.semester2}
                  onChange={(e) => setOccDialog({ ...occDialog, semester2: Math.max(0, Number(e.target.value)) })}
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOccDialog(null)}>Batal</Button>
            <Button disabled={savingOcc} onClick={submitOccurrence}>
              {savingOcc ? <Loader2 className="animate-spin" /> : <Save />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
