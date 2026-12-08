'use client'

import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FileUp,
  History,
  Loader2,
  Lock,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTable, type Column } from '@/components/shared/data-table'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { downloadXlsxWorkbook, type XlsxSheet } from '@/lib/export'
import { MONTH_OPTIONS, TODAY, datesForMonthRange, formatDate, formatRtpMonths, isOverdue, monthOfDate } from '@/lib/format'
import { CATEGORY_SHORT, IMPACT_LABELS, LIKELIHOOD_SCALE, isFraud } from '@/lib/risk-engine'
import { descendantIds, uid, useOrgName, useStore } from '@/lib/store'
import type { MonitoringEntry, Risk, RiskIncident, Rtp, RtpStatus, Triwulan } from '@/lib/types'

const RTP_STATUSES: RtpStatus[] = ['Berjalan', 'Selesai']
const EFFECTIVENESS_OPTIONS: MonitoringEntry['effectiveness'][] = ['Efektif', 'Kurang Efektif']
const TRIWULAN_LIST: Triwulan[] = ['I', 'II', 'III', 'IV']
const ALLOWED_FILES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

const PROBABILITY_LABELS: Record<number, string> = {
  1: 'Hampir Tidak Terjadi',
  2: 'Jarang Terjadi',
  3: 'Kadang Terjadi',
  4: 'Sering Terjadi',
  5: 'Sangat Sering Terjadi',
}

const IMPACT_SCORE_LABELS: Record<number, string> = {
  1: 'Tidak Signifikan',
  2: 'Rendah',
  3: 'Sedang',
  4: 'Tinggi',
  5: 'Sangat Tinggi',
}

function inferTriwulanFromDate(dateStr?: string): Triwulan {
  if (dateStr) {
    const m = monthOfDate(dateStr, 1)
    if (m <= 3) return 'I'
    if (m <= 6) return 'II'
    if (m <= 9) return 'III'
    return 'IV'
  }
  return 'I'
}

function rtpTriwulan(rtp: Rtp): Triwulan {
  const t = (rtp.target ?? '').toLowerCase()
  if (t.includes('triwulan iv')) return 'IV'
  if (t.includes('triwulan iii')) return 'III'
  if (t.includes('triwulan ii')) return 'II'
  if (t.includes('triwulan i')) return 'I'
  const sm = monthOfDate(rtp.startDate, 1)
  if (sm <= 3) return 'I'
  if (sm <= 6) return 'II'
  if (sm <= 9) return 'III'
  return 'IV'
}

function triwulanLabel(tw: Triwulan) {
  if (tw === 'I') return 'Triwulan I (Jan–Mar)'
  if (tw === 'II') return 'Triwulan II (Apr–Jun)'
  if (tw === 'III') return 'Triwulan III (Jul–Sep)'
  return 'Triwulan IV (Okt–Des)'
}

function triwulanMonthBounds(tw: Triwulan): { start: number; end: number; label: string } {
  if (tw === 'I') return { start: 1, end: 3, label: 'Januari – Maret' }
  if (tw === 'II') return { start: 4, end: 6, label: 'April – Juni' }
  if (tw === 'III') return { start: 7, end: 9, label: 'Juli – September' }
  return { start: 10, end: 12, label: 'Oktober – Desember' }
}

interface RtpRow {
  id: string
  rtp: Rtp
  risk: Risk
  triwulan: Triwulan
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
  planStartMonth: number
  planEndMonth: number
  status: RtpStatus
  effectiveness: MonitoringEntry['effectiveness']
  actualResult: string
  obstacles: string
  attachmentIds: string[]
}

interface IncidentFormState {
  id?: string
  riskId: string
  isNihil: boolean
  incidentDate: string
  triwulan: Triwulan
  incidentName: string
  location: string
  probabilityScore: number
  probabilityNote: string
  impactScore: number
  trigger: string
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
    incidents,
    attachments,
    settings,
    scopeOrgIds,
    isLocked,
    addMonitoring,
    saveRtp,
    saveIncident,
    deleteIncident,
    uploadAttachment,
    logExport,
  } = useStore()
  const orgName = useOrgName()

  const [tab, setTab] = useState<'incidents' | 'mitigasi' | 'history'>('incidents')
  const [twFilter, setTwFilter] = useState<'all' | Triwulan>('all')
  const [query, setQuery] = useState('')
  const [unitFilter, setUnitFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [nihilFilter, setNihilFilter] = useState<'all' | 'terjadi' | 'nihil'>('all')

  const [activeDialog, setActiveDialog] = useState<MonitoringFormState | null>(null)
  const [monError, setMonError] = useState('')
  const [savingMon, setSavingMon] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)

  const [incDialog, setIncDialog] = useState<IncidentFormState | null>(null)
  const [incError, setIncError] = useState('')
  const [savingInc, setSavingInc] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<RiskIncident | null>(null)

  const locked = !!user && (user.role !== 'user' || isLocked(user.orgId, year))
  const canEdit = mode === 'unit' && !locked

  const unitRisks = useMemo(
    () =>
      risks.filter(
        (r) =>
          r.year === year &&
          r.status !== 'arsip' &&
          (mode === 'company' || scopeOrgIds.includes(r.orgId)),
      ),
    [risks, year, mode, scopeOrgIds],
  )

  const scopedUnitIds = useMemo(() => {
    if (mode !== 'company' || unitFilter === 'all') return null
    return new Set(descendantIds(orgs, unitFilter))
  }, [mode, unitFilter, orgs])

  const unitOptions = useMemo(() => {
    const reporting = orgs.filter((o) => o.active && o.isReportingUnit)
    return [{ value: 'all', label: 'Semua Divisi / Cabang' }, ...reporting.map((o) => ({ value: o.id, label: o.name }))]
  }, [orgs])

  const allScopedIncidents = useMemo(
    () =>
      incidents.filter((inc) => {
        if (inc.year !== year) return false
        if (mode === 'unit' && !scopeOrgIds.includes(inc.orgId)) return false
        if (scopedUnitIds && !scopedUnitIds.has(inc.orgId)) return false
        return true
      }),
    [incidents, year, mode, scopeOrgIds, scopedUnitIds],
  )

  const filteredIncidents = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allScopedIncidents.filter((inc) => {
      if (twFilter !== 'all' && inc.triwulan !== twFilter) return false
      if (nihilFilter === 'terjadi' && inc.isNihil) return false
      if (nihilFilter === 'nihil' && !inc.isNihil) return false
      if (!q) return true
      const risk = risks.find((r) => r.id === inc.riskId)
      const haystack = [
        inc.incidentName,
        inc.location,
        inc.trigger,
        risk?.event ?? '',
        risk?.number ?? '',
        orgName(inc.orgId),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [allScopedIncidents, twFilter, nihilFilter, query, risks, orgName])

  const allScopedRtps: RtpRow[] = useMemo(() => {
    const rows: RtpRow[] = []
    for (const t of rtps) {
      const risk = unitRisks.find((r) => r.id === t.riskId)
      if (!risk) continue
      if (scopedUnitIds && !scopedUnitIds.has(risk.orgId)) continue
      const entries = monitoring
        .filter((m) => m.rtpId === t.id)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
      const latestMonitoring = entries[0]
      const late = isOverdue(t.endDate, t.status)
      rows.push({
        id: t.id,
        rtp: t,
        risk,
        triwulan: rtpTriwulan(t),
        latestMonitoring,
        effectiveStatus: late ? 'Terlambat' : t.status,
      })
    }
    return rows
  }, [rtps, unitRisks, scopedUnitIds, monitoring])

  const filteredRtps = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allScopedRtps.filter((row) => {
      if (twFilter !== 'all' && row.triwulan !== twFilter) return false
      if (statusFilter !== 'all' && row.effectiveStatus !== statusFilter) return false
      if (!q) return true
      const haystack = [
        row.risk.number,
        row.risk.event,
        row.rtp.description,
        row.rtp.pic,
        row.latestMonitoring?.actualResult ?? '',
        orgName(row.risk.orgId),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [allScopedRtps, twFilter, statusFilter, query, orgName])

  const historyRows: MonitoringHistoryRow[] = useMemo(() => {
    const rtpMap = new Map(allScopedRtps.map((r) => [r.rtp.id, r]))
    const q = query.trim().toLowerCase()
    return monitoring
      .filter((m) => rtpMap.has(m.rtpId))
      .map((entry) => {
        const ref = rtpMap.get(entry.rtpId)
        return { id: entry.id, entry, rtp: ref?.rtp, risk: ref?.risk }
      })
      .filter((row) => {
        if (!q) return true
        return [
          row.risk?.number ?? '',
          row.risk?.event ?? '',
          row.rtp?.description ?? '',
          row.entry.actualResult,
          row.entry.by,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      })
      .sort((a, b) => b.entry.reportDate.localeCompare(a.entry.reportDate))
  }, [allScopedRtps, monitoring, query])

  if (!ready || !user) return null

  const activeIncidentCount = allScopedIncidents.filter(
    (i) => !i.isNihil && (twFilter === 'all' || i.triwulan === twFilter),
  ).length
  const scopedTwRtps = allScopedRtps.filter((r) => twFilter === 'all' || r.triwulan === twFilter)
  const runningCount = scopedTwRtps.filter((r) => r.effectiveStatus === 'Berjalan').length
  const doneCount = scopedTwRtps.filter((r) => r.effectiveStatus === 'Selesai').length
  const overdueCount = scopedTwRtps.filter((r) => r.effectiveStatus === 'Terlambat').length

  const openIncidentDialog = (existing?: RiskIncident) => {
    setIncError('')
    if (existing) {
      setIncDialog({
        id: existing.id,
        riskId: existing.riskId,
        isNihil: existing.isNihil,
        incidentDate: existing.incidentDate || TODAY,
        triwulan: existing.triwulan,
        incidentName: existing.incidentName,
        location: existing.location,
        probabilityScore: existing.probabilityScore,
        probabilityNote: existing.probabilityNote ?? '',
        impactScore: existing.impactScore,
        trigger: existing.trigger,
      })
      return
    }
    const defaultRisk = unitRisks[0]
    const basis = defaultRisk ? (defaultRisk.residual ?? defaultRisk.inherent) : null
    const defaultTw: Triwulan = twFilter === 'all' ? inferTriwulanFromDate(TODAY) : twFilter
    setIncDialog({
      riskId: defaultRisk?.id ?? '',
      isNihil: false,
      incidentDate: TODAY,
      triwulan: defaultTw,
      incidentName: '',
      location: defaultRisk ? orgName(defaultRisk.orgId) : '',
      probabilityScore: basis?.likelihood ?? 3,
      probabilityNote: '',
      impactScore: basis?.impact ?? 3,
      trigger: '',
    })
  }

  const handleSelectIncidentRisk = (riskId: string) => {
    if (!incDialog) return
    const risk = unitRisks.find((r) => r.id === riskId)
    const basis = risk ? (risk.residual ?? risk.inherent) : null
    setIncDialog({
      ...incDialog,
      riskId,
      location: incDialog.location || (risk ? orgName(risk.orgId) : ''),
      probabilityScore: basis?.likelihood ?? incDialog.probabilityScore,
      impactScore: basis?.impact ?? incDialog.impactScore,
    })
  }

  const submitIncident = async () => {
    if (!incDialog) return
    if (!incDialog.riskId) {
      setIncError('Pilih risiko dari Risk Register terlebih dahulu.')
      return
    }
    if (!incDialog.isNihil && !incDialog.incidentName.trim()) {
      setIncError('Nama kejadian wajib diisi.')
      return
    }
    if (!incDialog.isNihil && !incDialog.incidentDate) {
      setIncError('Tanggal kejadian wajib dipilih.')
      return
    }

    setSavingInc(true)
    setIncError('')
    try {
      await saveIncident(
        {
          id: incDialog.id,
          riskId: incDialog.riskId,
          isNihil: incDialog.isNihil,
          incidentDate: incDialog.isNihil ? '' : incDialog.incidentDate,
          triwulan: incDialog.triwulan,
          incidentName: incDialog.isNihil ? 'NIHIL' : incDialog.incidentName.trim(),
          location: incDialog.isNihil ? '-' : incDialog.location.trim(),
          probabilityScore: incDialog.probabilityScore,
          probabilityNote: incDialog.probabilityNote.trim(),
          impactScore: incDialog.impactScore,
          trigger: incDialog.isNihil ? '-' : incDialog.trigger.trim(),
        },
        !!incDialog.id,
      )
      toast.success(incDialog.id ? 'Keterjadian risiko diperbarui' : 'Keterjadian risiko dicatat')
      setIncDialog(null)
    } catch (err) {
      setIncError(err instanceof Error ? err.message : 'Gagal menyimpan kejadian risiko')
    } finally {
      setSavingInc(false)
    }
  }

  const confirmDeleteIncident = async () => {
    if (!deleteTarget) return
    try {
      await deleteIncident(deleteTarget.id)
      toast.success('Catatan kejadian dihapus')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus kejadian')
    } finally {
      setDeleteTarget(null)
    }
  }

  const openMonitoringDialog = (row: RtpRow) => {
    setMonError('')
    const bounds = triwulanMonthBounds(row.triwulan)
    const rawSm = monthOfDate(row.rtp.startDate, bounds.start)
    const rawEm = monthOfDate(row.rtp.endDate, bounds.end)
    const sm = Math.min(bounds.end, Math.max(bounds.start, rawSm))
    const em = Math.min(bounds.end, Math.max(sm, rawEm))
    const prevEff = row.latestMonitoring?.effectiveness
    setActiveDialog({
      rtp: row.rtp,
      risk: row.risk,
      reportDate: TODAY,
      actualDate: row.latestMonitoring?.actualDate || (row.rtp.status === 'Selesai' ? TODAY : ''),
      planStartMonth: sm,
      planEndMonth: em,
      status: RTP_STATUSES.includes(row.rtp.status) ? row.rtp.status : 'Berjalan',
      effectiveness:
        prevEff && EFFECTIVENESS_OPTIONS.includes(prevEff)
          ? prevEff
          : ('' as MonitoringEntry['effectiveness']),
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
    if (!EFFECTIVENESS_OPTIONS.includes(activeDialog.effectiveness)) {
      setMonError('Efektivitas pengendalian wajib dipilih.')
      return
    }
    setSavingMon(true)
    setMonError('')
    try {
      const nextPlan = datesForMonthRange(activeDialog.risk.year, activeDialog.planStartMonth, activeDialog.planEndMonth)
      const origSm = monthOfDate(activeDialog.rtp.startDate, 1)
      const origEm = Math.max(origSm, monthOfDate(activeDialog.rtp.endDate, 12))
      if (
        activeDialog.planStartMonth !== origSm ||
        activeDialog.planEndMonth !== origEm ||
        activeDialog.rtp.target !== nextPlan.label
      ) {
        await saveRtp({
          ...activeDialog.rtp,
          startDate: nextPlan.startDate,
          endDate: nextPlan.endDate,
          target: nextPlan.label,
        })
      }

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

  const exportExcel = () => {
    const ownerLabel =
      mode === 'company' ? 'PERUMDA AIR MINUM TIRTA HITA BULELENG' : orgName(user.orgId).toUpperCase()
    const targetTriwulans = twFilter === 'all' ? TRIWULAN_LIST : [twFilter]
    const sheets: XlsxSheet[] = []

    for (const tw of targetTriwulans) {
      const twIncidents = allScopedIncidents
        .filter((i) => i.triwulan === tw)
        .sort((a, b) => (a.incidentDate || '').localeCompare(b.incidentDate || ''))
      const twNum = tw === 'I' ? '1' : tw === 'II' ? '2' : tw === 'III' ? '3' : '4'
      const incSheetName = tw === 'I' ? 'KETERJADIAN RISIKO TRIWULAN I' : `KETERJADIAN RISIKO TW ${twNum}`

      const incRows: XlsxSheet['rows'] = [
        [{ value: 'PEMANTAUAN TERHADAP KETERJADIAN RISIKO', style: 1 }],
        [],
        [{ value: 'Nama Unit Pemilik Risiko', style: 0 }, '', { value: `: ${ownerLabel}`, style: 0 }],
        [{ value: 'Tahun', style: 0 }, '', { value: `: ${year}`, style: 0 }],
        [{ value: 'Periode', style: 0 }, '', { value: `: TRIWULAN ${tw}`, style: 0 }],
        [],
        [
          { value: 'No', style: 2 },
          { value: 'Bagian / Unit', style: 2 },
          { value: 'Nama Kejadian', style: 2 },
          { value: 'Pernyataan Risiko', style: 2 },
          { value: 'Waktu Kejadian', style: 2 },
          { value: 'Tempat Kejadian', style: 2 },
          { value: 'Skor Probability', style: 2 },
          { value: 'Skor Dampak', style: 2 },
          { value: 'Pemicu Kejadian', style: 2 },
        ],
        [
          { value: '1', style: 3 },
          { value: '', style: 3 },
          { value: '2', style: 3 },
          { value: '3', style: 3 },
          { value: '4', style: 3 },
          { value: '5', style: 3 },
          { value: '6', style: 3 },
          { value: '', style: 3 },
          { value: '7', style: 3 },
        ],
      ]

      if (twIncidents.length === 0) {
        incRows.push([
          { value: 1, style: 4 },
          { value: ownerLabel, style: 4 },
          { value: 'NIHIL (Belum ada keterjadian tercatat)', style: 4 },
          { value: '-', style: 4 },
          { value: '-', style: 4 },
          { value: '-', style: 4 },
          { value: '-', style: 4 },
          { value: '-', style: 4 },
          { value: '-', style: 4 },
        ])
      } else {
        twIncidents.forEach((inc, idx) => {
          const risk = risks.find((r) => r.id === inc.riskId)
          const probText = inc.probabilityNote
            ? `${inc.probabilityNote} (${inc.probabilityScore} - ${PROBABILITY_LABELS[inc.probabilityScore] ?? ''})`
            : `${inc.probabilityScore} (${PROBABILITY_LABELS[inc.probabilityScore] ?? ''})`
          const impText = `${inc.impactScore} (${IMPACT_SCORE_LABELS[inc.impactScore] ?? ''})`
          incRows.push([
            { value: idx + 1, style: 4 },
            { value: orgName(inc.orgId), style: 4 },
            { value: inc.isNihil ? 'NIHIL' : inc.incidentName, style: 4 },
            { value: risk?.event ?? '-', style: 4 },
            { value: inc.isNihil ? `Belum ada kejadian selama Triwulan ${tw}` : formatDate(inc.incidentDate), style: 4 },
            { value: inc.location || '-', style: 4 },
            { value: probText, style: 4 },
            { value: impText, style: 4 },
            { value: inc.trigger || '-', style: 4 },
          ])
        })
      }

      sheets.push({
        name: incSheetName,
        rows: incRows,
        merges: ['A1:I1', 'G8:H8'],
        colWidths: [6, 24, 34, 38, 22, 26, 26, 18, 38],
      })

      const twRtps = allScopedRtps.filter((r) => r.triwulan === tw)
      const mitSheetName = `MITIGASI TW ${twNum}`
      const mitRows: XlsxSheet['rows'] = [
        [{ value: `MITIGASI RISIKO - TRIWULAN ${tw}`, style: 1 }],
        [],
        [
          { value: 'NO', style: 2 },
          { value: 'PERNYATAAN RISIKO', style: 2 },
          { value: 'MITIGASI', style: 2 },
          { value: 'BAGIAN', style: 2 },
        ],
      ]

      if (twRtps.length === 0) {
        mitRows.push([
          { value: 1, style: 4 },
          { value: '-', style: 4 },
          { value: 'Belum ada rencana mitigasi pada triwulan ini', style: 4 },
          { value: ownerLabel, style: 4 },
        ])
      } else {
        twRtps.forEach((row, idx) => {
          const mitigasiText = row.latestMonitoring?.actualResult
            ? `${row.rtp.description}\nProgres: ${row.latestMonitoring.actualResult} (${row.effectiveStatus})`
            : `${row.rtp.description} (${row.effectiveStatus})`
          mitRows.push([
            { value: idx + 1, style: 4 },
            { value: row.risk.event, style: 4 },
            { value: mitigasiText, style: 4 },
            { value: orgName(row.risk.orgId), style: 4 },
          ])
        })
      }

      sheets.push({
        name: mitSheetName,
        rows: mitRows,
        merges: ['A1:D1'],
        colWidths: [6, 44, 52, 26],
      })
    }

    const suffix = twFilter === 'all' ? 'tw-1-4' : `tw-${twFilter.toLowerCase()}`
    downloadXlsxWorkbook(`monitoring-pengendalian-${year}-${suffix}.xlsx`, sheets)
    logExport(`Monitoring & Keterjadian Risiko ${year} (${twFilter === 'all' ? 'TW I-IV' : `TW ${twFilter}`}) [Excel]`)
    toast.success('File Excel (.xlsx) berhasil diunduh')
  }

  const exportPdf = () => {
    logExport(`Monitoring & Keterjadian Risiko ${year} (${twFilter === 'all' ? 'TW I-IV' : `TW ${twFilter}`}) [PDF]`)
    window.print()
  }

  const rtpColumns: Column<RtpRow>[] = [
    {
      key: 'risk',
      header: 'Pernyataan Risiko',
      cell: (row) => (
        <div className="flex max-w-sm flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-pale px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand">
              {row.risk.number}
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {CATEGORY_SHORT[row.risk.category]}
            </span>
            {isFraud(row.risk.category, row.risk.fraudIndicator) && <FraudBadge />}
          </div>
          <span className="font-medium leading-snug text-foreground">{row.risk.event}</span>
          <span className="text-[11px] text-muted-foreground">{orgName(row.risk.orgId)}</span>
        </div>
      ),
    },
    {
      key: 'mitigation',
      header: 'Mitigasi / Tindak Pengendalian',
      cell: (row) => (
        <div className="flex max-w-md flex-col gap-1">
          <span className="leading-snug text-foreground">{row.rtp.description}</span>
          <span className="text-[11px] text-muted-foreground">
            Output: {row.rtp.outputIndicator} · PJ: {row.rtp.pic}
          </span>
          {row.latestMonitoring && (
            <span className="text-[11px] text-brand">
              Progres ({formatDate(row.latestMonitoring.reportDate)}): {row.latestMonitoring.actualResult}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'schedule',
      header: 'Triwulan / Jadwal',
      cell: (row) => (
        <div className="flex flex-col gap-1 text-xs">
          <span className="inline-flex w-fit items-center rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-brand">
            TW {row.triwulan}
          </span>
          <span className="text-muted-foreground">{triwulanMonthBounds(row.triwulan).label}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Efektivitas',
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <RtpStatusBadge status={row.effectiveStatus} />
          <span className="text-[11px] text-muted-foreground">
            {row.latestMonitoring?.effectiveness ?? 'Belum dinilai'}
          </span>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      className: 'text-right',
      cell: (row) => (
        <Button
          size="sm"
          variant={canEdit ? 'default' : 'outline'}
          onClick={() => openMonitoringDialog(row)}
        >
          {canEdit ? 'Catat Progres' : 'Lihat Riwayat'}
        </Button>
      ),
    },
  ]

  const dialogAttachments = activeDialog
    ? attachments.filter((a) => a.riskId === activeDialog.risk.id)
    : []
  const dialogHistory = activeDialog
    ? monitoring
        .filter((m) => m.rtpId === activeDialog.rtp.id)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
    : []

  const printTriwulans = twFilter === 'all' ? TRIWULAN_LIST : [twFilter]

  return (
    <div className="flex flex-col gap-6">
      {/* Screen UI */}
      <div className="no-print flex flex-col gap-6">
        <PageHeader
          title={mode === 'company' ? 'Monitoring Pengendalian Perusahaan' : 'Monitoring & Pengendalian Risiko'}
          description="Pemantauan keterjadian risiko berdasarkan tanggal kejadian dan progres mitigasi per Triwulan (I–IV)."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={exportExcel}>
                <FileSpreadsheet /> Unduh Excel
              </Button>
              <Button variant="outline" onClick={exportPdf}>
                <Printer /> Unduh PDF
              </Button>
              {canEdit && (
                <Button className="bg-brand-gradient" onClick={() => openIncidentDialog()}>
                  <Plus /> Catat Kejadian
                </Button>
              )}
            </div>
          }
        />

        {locked && (
          <p className="flex items-center gap-2 rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
            <Lock className="size-4 shrink-0" aria-hidden />
            Laporan divisi periode {year} telah disetujui/dikunci atau Anda dalam mode baca.
          </p>
        )}

        {/* Triwulan Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: 'all', label: 'Semua Triwulan' },
                { value: 'I', label: 'Triwulan I (Jan–Mar)' },
                { value: 'II', label: 'Triwulan II (Apr–Jun)' },
                { value: 'III', label: 'Triwulan III (Jul–Sep)' },
                { value: 'IV', label: 'Triwulan IV (Okt–Des)' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={twFilter === opt.value ? 'default' : 'ghost'}
                className={twFilter === opt.value ? 'bg-brand-gradient' : ''}
                onClick={() => setTwFilter(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            Periode Tahun <strong className="text-foreground">{year}</strong>
          </span>
        </div>

        {/* Summary Cards */}
        <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatCard tone="t" label="Kejadian Tercatat" value={activeIncidentCount} icon={History} />
          <StatCard tone="brand" label="Total Mitigasi (RTP)" value={scopedTwRtps.length} icon={ShieldCheck} />
          <StatCard label="RTP Berjalan" value={runningCount} icon={Activity} />
          <StatCard tone="r" label="RTP Selesai" value={doneCount} icon={CheckCircle2} />
          <StatCard tone="st" label="RTP Terlambat" value={overdueCount} icon={AlertTriangle} />
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="gap-4">
          <div className="no-scrollbar overflow-x-auto">
            <TabsList>
              <TabsTrigger value="incidents">
                Keterjadian Risiko ({filteredIncidents.length})
              </TabsTrigger>
              <TabsTrigger value="mitigasi">
                Mitigasi Risiko / RTP ({filteredRtps.length})
              </TabsTrigger>
              <TabsTrigger value="history">
                Riwayat Progres ({historyRows.length})
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Filter Row */}
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kejadian, pernyataan risiko, lokasi, pemicu, atau mitigasi..."
                className="pl-9"
              />
            </div>
            {mode === 'company' && (
              <SimpleSelect
                ariaLabel="Filter bagian atau cabang"
                value={unitFilter}
                onChange={setUnitFilter}
                options={unitOptions}
                className="w-full lg:w-60"
              />
            )}
            {tab === 'incidents' && (
              <SimpleSelect
                ariaLabel="Filter status kejadian"
                value={nihilFilter}
                onChange={(v) => setNihilFilter(v as typeof nihilFilter)}
                options={[
                  { value: 'all', label: 'Semua Status Kejadian' },
                  { value: 'terjadi', label: 'Ada Kejadian' },
                  { value: 'nihil', label: 'NIHIL (Tidak Ada Kejadian)' },
                ]}
                className="w-full lg:w-52"
              />
            )}
            {tab === 'mitigasi' && (
              <SimpleSelect
                ariaLabel="Filter status RTP"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[{ value: 'all', label: 'Semua Status RTP' }, ...RTP_STATUSES.map((s) => ({ value: s, label: s }))]}
                className="w-full lg:w-48"
              />
            )}
          </div>

          {/* Tab 1: Keterjadian Risiko */}
          <TabsContent value="incidents" className="m-0 flex flex-col gap-3">
            {filteredIncidents.length === 0 ? (
              <Panel>
                <div className="flex flex-col items-center gap-3 py-10 text-center">
                  <CalendarDays className="size-8 text-muted-foreground/60" />
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-semibold text-foreground">Belum ada catatan keterjadian risiko</p>
                    <p className="text-xs text-muted-foreground">
                      Catat kejadian risiko beserta tanggal kejadian, lokasi, pemicu, dan skor dampak/kemungkinannya.
                    </p>
                  </div>
                  {canEdit && (
                    <Button size="sm" className="bg-brand-gradient" onClick={() => openIncidentDialog()}>
                      <Plus /> Catat Kejadian Pertama
                    </Button>
                  )}
                </div>
              </Panel>
            ) : (
              <div className="grid gap-3">
                {filteredIncidents.map((inc) => {
                  const risk = risks.find((r) => r.id === inc.riskId)
                  return (
                    <div
                      key={inc.id}
                      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-brand/30"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                            Triwulan {inc.triwulan}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                            <CalendarDays className="size-3 text-brand" />
                            {inc.isNihil ? 'NIHIL (Tidak ada kejadian)' : formatDate(inc.incidentDate)}
                          </span>
                          {risk && (
                            <span className="rounded bg-pale px-2 py-0.5 font-mono text-[11px] font-semibold text-brand">
                              {risk.number}
                            </span>
                          )}
                          <span className="text-xs font-medium text-muted-foreground">{orgName(inc.orgId)}</span>
                        </div>
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Ubah kejadian"
                              onClick={() => openIncidentDialog(inc)}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Hapus kejadian"
                              onClick={() => setDeleteTarget(inc)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
                        <div className="flex flex-col gap-1.5">
                          <h3 className="text-sm font-semibold leading-snug text-foreground">
                            {inc.isNihil ? 'NIHIL — Belum ada kejadian selama periode ini' : inc.incidentName}
                          </h3>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            <strong className="text-foreground/80">Pernyataan Risiko:</strong> {risk?.event ?? '-'}
                          </p>
                          {inc.trigger && inc.trigger !== '-' && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              <strong className="text-foreground/80">Pemicu Kejadian:</strong> {inc.trigger}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col justify-between gap-2 rounded-lg bg-muted/40 p-3 text-xs">
                          <div className="flex items-start gap-1.5 text-muted-foreground">
                            <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand" />
                            <span>{inc.location || '-'}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 border-t pt-2">
                            <div>
                              <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                                Skor Probability
                              </span>
                              <span className="font-semibold text-foreground">
                                {inc.probabilityScore} ({PROBABILITY_LABELS[inc.probabilityScore] ?? ''})
                              </span>
                              {inc.probabilityNote && (
                                <span className="block text-[11px] text-muted-foreground">{inc.probabilityNote}</span>
                              )}
                            </div>
                            <div>
                              <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                                Skor Dampak
                              </span>
                              <span className="font-semibold text-foreground">
                                {inc.impactScore} ({IMPACT_SCORE_LABELS[inc.impactScore] ?? ''})
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </TabsContent>

          {/* Tab 2: Mitigasi Risiko / RTP */}
          <TabsContent value="mitigasi" className="m-0">
            <DataTable
              rows={filteredRtps}
              columns={rtpColumns}
              emptyTitle="Belum ada rencana mitigasi (RTP) pada triwulan ini."
            />
          </TabsContent>

          {/* Tab 3: Riwayat Progres */}
          <TabsContent value="history" className="m-0">
            <Panel title="Riwayat Pemantauan Mitigasi" bodyClassName="p-0">
              <ul className="divide-y">
                {historyRows.length === 0 && (
                  <li className="px-5 py-8 text-center text-xs text-muted-foreground">
                    Belum ada riwayat catatan monitoring.
                  </li>
                )}
                {historyRows.map(({ id, entry, rtp, risk }) => (
                  <li key={id} className="flex flex-col gap-1.5 px-5 py-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <RtpStatusBadge status={entry.status} />
                        {risk && <span className="font-mono font-semibold text-brand">{risk.number}</span>}
                        <span className="font-medium text-foreground">{risk?.event ?? '-'}</span>
                      </div>
                      <span className="text-muted-foreground">
                        {formatDate(entry.reportDate)} · {entry.by}
                      </span>
                    </div>
                    {rtp && <p className="text-muted-foreground">Mitigasi: {rtp.description}</p>}
                    <p className="text-[13px] leading-relaxed text-foreground">{entry.actualResult}</p>
                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span>
                        Efektivitas: <strong className="text-foreground">{entry.effectiveness}</strong>
                      </span>
                      {entry.obstacles && entry.obstacles !== '-' && <span>Kendala: {entry.obstacles}</span>}
                    </div>
                    {entry.attachmentIds.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {entry.attachmentIds.map((attId) => {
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
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[11px]"
                            >
                              <Paperclip className="size-3" /> {att.name}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          </TabsContent>
        </Tabs>
      </div>

      {/* Print / PDF Layout */}
      <div className="hidden print:block text-[11px] text-black">
        {printTriwulans.map((tw) => {
          const twIncidents = allScopedIncidents
            .filter((i) => i.triwulan === tw)
            .sort((a, b) => (a.incidentDate || '').localeCompare(b.incidentDate || ''))
          const twRtps = allScopedRtps.filter((r) => r.triwulan === tw)
          const unitLabel =
            mode === 'company' ? 'PERUMDA AIR MINUM TIRTA HITA BULELENG' : orgName(user.orgId).toUpperCase()

          return (
            <div key={tw} className="mb-8 break-after-page">
              <h2 className="mb-2 text-center text-sm font-bold uppercase">
                PEMANTAUAN TERHADAP KETERJADIAN RISIKO — TRIWULAN {tw}
              </h2>
              <div className="mb-3 grid grid-cols-[180px_1fr] gap-y-0.5 text-[11px]">
                <span>Nama Unit Pemilik Risiko</span>
                <span>: {unitLabel}</span>
                <span>Tahun</span>
                <span>: {year}</span>
                <span>Periode</span>
                <span>: {triwulanLabel(tw)}</span>
              </div>

              <table className="mb-6 w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-200 font-bold">
                    <th className="border border-black px-2 py-1">No</th>
                    <th className="border border-black px-2 py-1">Bagian / Unit</th>
                    <th className="border border-black px-2 py-1">Nama Kejadian</th>
                    <th className="border border-black px-2 py-1">Pernyataan Risiko</th>
                    <th className="border border-black px-2 py-1">Waktu Kejadian</th>
                    <th className="border border-black px-2 py-1">Tempat Kejadian</th>
                    <th className="border border-black px-2 py-1">Skor Probability</th>
                    <th className="border border-black px-2 py-1">Skor Dampak</th>
                    <th className="border border-black px-2 py-1">Pemicu Kejadian</th>
                  </tr>
                </thead>
                <tbody>
                  {twIncidents.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="border border-black px-2 py-2 text-center">
                        NIHIL — Belum ada keterjadian tercatat pada Triwulan {tw}.
                      </td>
                    </tr>
                  ) : (
                    twIncidents.map((inc, idx) => {
                      const risk = risks.find((r) => r.id === inc.riskId)
                      return (
                        <tr key={inc.id}>
                          <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                          <td className="border border-black px-2 py-1">{orgName(inc.orgId)}</td>
                          <td className="border border-black px-2 py-1">
                            {inc.isNihil ? 'NIHIL' : inc.incidentName}
                          </td>
                          <td className="border border-black px-2 py-1">{risk?.event ?? '-'}</td>
                          <td className="border border-black px-2 py-1">
                            {inc.isNihil ? `Belum ada kejadian TW ${tw}` : formatDate(inc.incidentDate)}
                          </td>
                          <td className="border border-black px-2 py-1">{inc.location || '-'}</td>
                          <td className="border border-black px-2 py-1">
                            {inc.probabilityNote ? `${inc.probabilityNote} ` : ''}
                            {inc.probabilityScore} ({PROBABILITY_LABELS[inc.probabilityScore] ?? ''})
                          </td>
                          <td className="border border-black px-2 py-1">
                            {inc.impactScore} ({IMPACT_SCORE_LABELS[inc.impactScore] ?? ''})
                          </td>
                          <td className="border border-black px-2 py-1">{inc.trigger || '-'}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>

              <h3 className="mb-2 text-center text-xs font-bold uppercase">
                MITIGASI RISIKO — TRIWULAN {tw}
              </h3>
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-200 font-bold">
                    <th className="w-8 border border-black px-2 py-1">NO</th>
                    <th className="border border-black px-2 py-1">PERNYATAAN RISIKO</th>
                    <th className="border border-black px-2 py-1">MITIGASI</th>
                    <th className="w-40 border border-black px-2 py-1">BAGIAN</th>
                  </tr>
                </thead>
                <tbody>
                  {twRtps.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="border border-black px-2 py-2 text-center">
                        Belum ada rencana mitigasi pada Triwulan {tw}.
                      </td>
                    </tr>
                  ) : (
                    twRtps.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-2 py-1">{row.risk.event}</td>
                        <td className="border border-black px-2 py-1">
                          {row.rtp.description}
                          {row.latestMonitoring?.actualResult
                            ? ` — Progres: ${row.latestMonitoring.actualResult}`
                            : ''}
                        </td>
                        <td className="border border-black px-2 py-1">{orgName(row.risk.orgId)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )
        })}
      </div>

      {/* Dialog: Catat / Ubah Keterjadian Risiko */}
      <Dialog open={!!incDialog} onOpenChange={(o) => !o && setIncDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{incDialog?.id ? 'Ubah Catatan Keterjadian Risiko' : 'Catat Keterjadian Risiko'}</DialogTitle>
            <DialogDescription>
              Pilih risiko dari Risk Register dan tentukan tanggal kejadian, tempat, skor, serta pemicu kejadian.
            </DialogDescription>
          </DialogHeader>

          {incDialog && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Risiko (Pernyataan Risiko)" htmlFor="inc-risk" required className="md:col-span-2">
                <SimpleSelect
                  id="inc-risk"
                  placeholder="Pilih risiko..."
                  value={incDialog.riskId}
                  onChange={handleSelectIncidentRisk}
                  options={unitRisks.map((r) => ({ value: r.id, label: `${r.number} · ${r.event}` }))}
                />
              </Field>

              <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3.5 py-2.5 md:col-span-2">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-foreground">Belum ada kejadian (NIHIL)</span>
                  <span className="text-[11px] text-muted-foreground">
                    Aktifkan apabila tidak terdapat kejadian risiko pada triwulan ini.
                  </span>
                </div>
                <Switch
                  checked={incDialog.isNihil}
                  onCheckedChange={(v) => setIncDialog({ ...incDialog, isNihil: v })}
                />
              </div>

              <Field label="Tanggal Kejadian" htmlFor="inc-date" required={!incDialog.isNihil}>
                <Input
                  id="inc-date"
                  type="date"
                  disabled={incDialog.isNihil}
                  value={incDialog.incidentDate}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setIncDialog({
                      ...incDialog,
                      incidentDate: nextDate,
                      triwulan: nextDate ? inferTriwulanFromDate(nextDate) : incDialog.triwulan,
                    })
                  }}
                />
              </Field>

              <Field label="Triwulan Pelaporan" htmlFor="inc-tw" required>
                <SimpleSelect
                  id="inc-tw"
                  value={incDialog.triwulan}
                  onChange={(v) => setIncDialog({ ...incDialog, triwulan: v as Triwulan })}
                  options={TRIWULAN_LIST.map((t) => ({ value: t, label: triwulanLabel(t) }))}
                />
              </Field>

              {!incDialog.isNihil && (
                <>
                  <Field label="Nama Kejadian" htmlFor="inc-name" required className="md:col-span-2">
                    <Textarea
                      id="inc-name"
                      rows={2}
                      value={incDialog.incidentName}
                      onChange={(e) => setIncDialog({ ...incDialog, incidentName: e.target.value })}
                      placeholder="Uraikan nama kejadian yang terjadi"
                    />
                  </Field>

                  <Field label="Tempat Kejadian" htmlFor="inc-loc" className="md:col-span-2">
                    <Input
                      id="inc-loc"
                      value={incDialog.location}
                      onChange={(e) => setIncDialog({ ...incDialog, location: e.target.value })}
                      placeholder="Masukkan tempat kejadian"
                    />
                  </Field>
                </>
              )}

              <Field label="Skor Probability (1–5)" htmlFor="inc-prob" required>
                <SimpleSelect
                  id="inc-prob"
                  value={String(incDialog.probabilityScore)}
                  onChange={(v) => setIncDialog({ ...incDialog, probabilityScore: Number(v) })}
                  options={LIKELIHOOD_SCALE.map((s) => ({
                    value: String(s.score),
                    label: `${s.score} – ${PROBABILITY_LABELS[s.score]}`,
                  }))}
                />
              </Field>

              <Field label="Skor Dampak (1–5)" htmlFor="inc-imp" required>
                <SimpleSelect
                  id="inc-imp"
                  value={String(incDialog.impactScore)}
                  onChange={(v) => setIncDialog({ ...incDialog, impactScore: Number(v) })}
                  options={IMPACT_LABELS.map((_, i) => ({
                    value: String(i + 1),
                    label: `${i + 1} – ${IMPACT_SCORE_LABELS[i + 1]}`,
                  }))}
                />
              </Field>

              {!incDialog.isNihil && (
                <Field label="Pemicu Kejadian" htmlFor="inc-trig" className="md:col-span-2">
                  <Textarea
                    id="inc-trig"
                    rows={2}
                    value={incDialog.trigger}
                    onChange={(e) => setIncDialog({ ...incDialog, trigger: e.target.value })}
                    placeholder="Penyebab atau pemicu terjadinya kejadian"
                  />
                </Field>
              )}

              {incError && (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">
                  {incError}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setIncDialog(null)}>
              Batal
            </Button>
            <Button className="bg-brand-gradient" disabled={savingInc} onClick={submitIncident}>
              {savingInc ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}
              {savingInc ? 'Menyimpan...' : 'Simpan Kejadian'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus catatan kejadian risiko?"
        description={
          deleteTarget
            ? `Catatan "${deleteTarget.incidentName}" akan dihapus dari pemantauan triwulan ${deleteTarget.triwulan}.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={confirmDeleteIncident}
      />

      {/* Dialog: Pemantauan Mitigasi / RTP */}
      <Dialog open={!!activeDialog} onOpenChange={(o) => !o && setActiveDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pemantauan Mitigasi — {activeDialog?.risk.number}</DialogTitle>
            <DialogDescription>
              {activeDialog?.risk.event} — {activeDialog?.rtp.description}
            </DialogDescription>
          </DialogHeader>

          {activeDialog && (
            <div className="flex flex-col gap-5">
              <div className="grid gap-3 rounded-lg bg-muted/50 p-3.5 text-xs md:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Strategi: </span>
                  <strong className="text-foreground">{activeDialog.rtp.strategy}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Penanggung Jawab: </span>
                  <strong className="text-foreground">{activeDialog.rtp.pic}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Jadwal Rencana: </span>
                  <strong className="text-foreground">
                    {formatRtpMonths(activeDialog.rtp.target, activeDialog.rtp.startDate, activeDialog.rtp.endDate)}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Indikator Keluaran: </span>
                  <strong className="text-foreground">{activeDialog.rtp.outputIndicator}</strong>
                </div>
              </div>

              {canEdit && (
                <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-2">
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
                  <Field label="Bulan mulai rencana" htmlFor="mon-pm-start" required>
                    <SimpleSelect
                      id="mon-pm-start"
                      value={String(activeDialog.planStartMonth)}
                      onChange={(v) => {
                        const sm = Number(v)
                        setActiveDialog({
                          ...activeDialog,
                          planStartMonth: sm,
                          planEndMonth: Math.max(sm, activeDialog.planEndMonth),
                        })
                      }}
                      options={(() => {
                        const b = triwulanMonthBounds(rtpTriwulan(activeDialog.rtp))
                        return MONTH_OPTIONS.filter((m) => Number(m.value) >= b.start && Number(m.value) <= b.end)
                      })()}
                    />
                  </Field>
                  <Field label="Bulan selesai rencana" htmlFor="mon-pm-end" required>
                    <SimpleSelect
                      id="mon-pm-end"
                      value={String(activeDialog.planEndMonth)}
                      onChange={(v) =>
                        setActiveDialog({
                          ...activeDialog,
                          planEndMonth: Math.max(activeDialog.planStartMonth, Number(v)),
                        })
                      }
                      options={(() => {
                        const b = triwulanMonthBounds(rtpTriwulan(activeDialog.rtp))
                        return MONTH_OPTIONS.filter((m) => Number(m.value) >= b.start && Number(m.value) <= b.end)
                      })()}
                    />
                  </Field>
                  <Field label="Waktu realisasi" htmlFor="mon-adate">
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
                      placeholder="Pilih efektivitas"
                      value={EFFECTIVENESS_OPTIONS.includes(activeDialog.effectiveness) ? activeDialog.effectiveness : ''}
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
                      placeholder="Uraikan capaian progres, realisasi output, dan hasil mitigasi"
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
                      <p className="text-[11px] text-muted-foreground">
                        Belum ada lampiran pada risiko ini. Anda dapat mengunggah bukti baru di atas.
                      </p>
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
              <Button className="bg-brand-gradient" disabled={savingMon} onClick={submitMonitoring}>
                {savingMon ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}
                {savingMon ? 'Menyimpan...' : 'Simpan Catatan'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
