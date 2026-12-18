'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Activity, AlertTriangle, CalendarDays, Check, CheckCircle2, CircleDashed, FileSpreadsheet, History, ListChecks, ListTodo, Lock, MapPin, Paperclip, Pencil, Plus, Printer, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { AttachmentPreviewDialog, downloadAttachment } from '@/components/shared/attachment-file'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTable, type Column } from '@/components/shared/data-table'
import { FraudBadge, RtpStatusBadge } from '@/components/shared/badges'
import { PageHeader, Panel, ReadOnlyNote, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { isPhoto } from '@/lib/export/doc-photo'
import { today, formatDate, formatRtpMonths } from '@/lib/format'
import { RTP_STATUS_LIST, TRIWULAN_RANGE, effectiveRtpStatus, isRtpStarted, isYearNotOpened, triwulanOfMonth, triwulanState, type TriwulanState } from '@/lib/recap'
import { CATEGORY_SHORT, isFraud } from '@/lib/risk-engine'
import { cn } from '@/lib/utils'
import { descendantIds, uid, useOrgName, useStore } from '@/lib/store'
import type { Attachment, MonitoringEntry, RiskIncident, Rtp, RtpStatus, Triwulan } from '@/lib/types'
import { exportMonitoringExcel } from './monitoring-excel'
import { MonitoringPrint } from './monitoring-print'
import { IncidentDialog } from './incident-dialog'
import { ProgressDialog } from './progress-dialog'
import { UnlockRequestNotice } from './unlock-request-notice'
import { RTP_STATUSES, EFFECTIVENESS_OPTIONS, TRIWULAN_LIST, ALLOWED_FILES, PROBABILITY_LABELS, IMPACT_SCORE_LABELS, entryTriwulan, inferTriwulanFromDate, triwulanStarted, type RtpRow, type MonitoringHistoryRow, type MonitoringFormState, type IncidentFormState } from './monitoring-shared'

const INCOMPLETE = 'belum-lengkap'

/** Kartu ringkasan yang bisa diklik untuk menyaring tabel. */
function CardFilter({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={cn('rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&>div]:h-full', active && 'ring-2 ring-brand')}
    >
      {children}
    </button>
  )
}

function CompletenessMark({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', ok ? 'text-risk-r' : 'font-medium text-risk-t')}>
      {ok ? <Check className="size-3.5" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
      {label}
      <span className="sr-only">{ok ? 'sudah ada' : 'belum ada'}</span>
    </span>
  )
}

export type MonitoringSection = 'pengendalian' | 'keterjadian'

const TRIWULAN_STATE_TEXT: Record<TriwulanState, string> = {
  berjalan: 'Berjalan',
  belum: 'Belum dimulai',
  berakhir: 'Sudah berakhir',
  admin: 'Ditutup admin',
  dibuka: 'Dibuka kembali oleh admin',
}

/**
 * Halaman Pengendalian Risiko (progres mitigasi/RTP) dan Keterjadian Risiko memakai data dan kunci yang sama,
 * jadi keduanya dibangun dari satu komponen; `section` menentukan bagian yang tampil.
 */
export function MonitoringView({ mode, section }: { mode: 'unit' | 'company'; section: MonitoringSection }) {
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
    periods,
    unlockRequests,
    scopeOrgIds,
    isMonitoringLocked,
    addMonitoring,
    updateMonitoring,
    deleteMonitoring,
    markNihil,
    saveIncident,
    deleteIncident,
    uploadAttachment,
    logExport,
  } = useStore()
  const orgName = useOrgName()

  const isIncidents = section === 'keterjadian'
  const [tab, setTab] = useState<'incidents' | 'mitigasi' | 'history'>(isIncidents ? 'incidents' : 'mitigasi')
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
  const [deleteEntry, setDeleteEntry] = useState<MonitoringEntry | null>(null)
  const [confirmNihil, setConfirmNihil] = useState(false)
  const [previewAtt, setPreviewAtt] = useState<Attachment | null>(null)

  const locked = !!user && (user.role !== 'user' || isMonitoringLocked(user.orgId, year))
  const canEdit = mode === 'unit' && !locked
  // Triwulan yang sudah berakhir atau ditutup Super Admin tidak dapat dicatat lagi oleh divisi.
  const todayStr = today()
  const twState = (tw: Triwulan): TriwulanState => {
    const state = triwulanState(periods, year, tw, todayStr)
    // Pengajuan yang disetujui membuka triwulan hanya untuk divisi pengajunya.
    const unlocked =
      mode === 'unit' &&
      unlockRequests.some((r) => r.orgId === user?.orgId && r.year === year && r.triwulan === tw && r.status === 'disetujui')
    return unlocked && (state === 'berakhir' || state === 'admin') ? 'dibuka' : state
  }
  const twClosed = (tw: Triwulan) => {
    const state = twState(tw)
    return state === 'berakhir' || state === 'admin'
  }
  const canEditTw = (tw: Triwulan) => canEdit && !twClosed(tw)
  // Progres baru hanya dicatat pada triwulan yang sedang berjalan.
  const currentTw: Triwulan | null = year === Number(todayStr.slice(0, 4)) ? inferTriwulanFromDate(todayStr) : null
  const progressTw: Triwulan | null = twFilter === 'all' ? currentTw : twFilter
  // Triwulan yang sudah lewat hanya dapat dicatat bila dibuka kembali oleh Super Admin.
  const canRecordProgress = canEdit && !!progressTw && ['berjalan', 'dibuka'].includes(twState(progressTw))
  // Catatan baru untuk triwulan yang dibuka kembali diberi tanggal akhir triwulan itu.
  const defaultReportDate =
    progressTw && progressTw !== currentTw ? `${year}-${TRIWULAN_RANGE[progressTw].end}` : todayStr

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

  /**
   * Status RTP pada akhir triwulan terpilih: dari catatan progres terakhir sampai triwulan itu,
   * Terlambat bila belum selesai padahal jadwalnya sudah lewat. Tanpa catatan berarti Belum Dimulai.
   */
  const statusInTriwulan = (t: Rtp, entries: MonitoringEntry[], tw: Triwulan): RtpStatus => {
    if (t.status === 'Dibatalkan') return 'Dibatalkan'
    const twEnd = `${year}-${TRIWULAN_RANGE[tw].end}`
    const cutoff = twEnd < todayStr ? twEnd : todayStr
    const base = entries.find((m) => m.reportDate <= twEnd)?.status ?? 'Belum Dimulai'
    return base !== 'Selesai' && base !== 'Dibatalkan' && !!t.endDate && t.endDate < cutoff ? 'Terlambat' : base
  }

  // Daftar mitigasi (RTP) sama untuk Triwulan I–IV; yang berbeda per triwulan hanya catatan progresnya.
  const allScopedRtps: RtpRow[] = useMemo(() => {
    const rows: RtpRow[] = []
    const twEnd = twFilter === 'all' ? todayStr : `${year}-${TRIWULAN_RANGE[twFilter].end}`
    const startCutoff = twEnd < todayStr ? twEnd : todayStr
    for (const t of rtps) {
      const risk = unitRisks.find((r) => r.id === t.riskId)
      if (!risk) continue
      if (scopedUnitIds && !scopedUnitIds.has(risk.orgId)) continue
      const entries = monitoring
        .filter((m) => m.rtpId === t.id)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
      const twEntries = twFilter === 'all' ? entries : entries.filter((m) => entryTriwulan(m) === twFilter)
      const hasNote = twEntries.length > 0
      const hasPhoto = attachments.some(
        (a) =>
          isPhoto(a) &&
          ((twFilter === 'all' && a.rtpId === t.id) || twEntries.some((m) => m.attachmentIds.includes(a.id))),
      )
      const started = isRtpStarted(t, startCutoff)
      rows.push({
        id: t.id,
        rtp: t,
        risk,
        entries,
        latestMonitoring: twEntries[0],
        effectiveStatus: twFilter === 'all' ? effectiveRtpStatus(t) : statusInTriwulan(t, entries, twFilter),
        hasNote,
        hasPhoto,
        started,
        complete: t.status === 'Dibatalkan' || !started || (hasNote && hasPhoto),
      })
    }
    // Yang belum lengkap tampil lebih dulu.
    return rows.sort((a, b) => Number(a.complete) - Number(b.complete))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rtps, unitRisks, scopedUnitIds, monitoring, attachments, twFilter, year, todayStr])

  // Tautan dari Risk Register (?rtp=...) langsung membuka form catatan untuk RTP tersebut.
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const requestedRtp = searchParams.get('rtp')
  const requestedNew = searchParams.get('catat') === '1'
  useEffect(() => {
    if (!ready || !user || (!requestedRtp && !requestedNew)) return
    if (!isIncidents && requestedRtp) {
      setTab('mitigasi')
      const row = allScopedRtps.find((r) => r.rtp.id === requestedRtp)
      if (row) openMonitoringDialog(row)
    }
    // Pintasan "Catat Keterjadian" dari dashboard langsung membuka form kejadian.
    if (isIncidents && requestedNew && canEdit) openIncidentDialog()
    // Parameter dihapus supaya form tidak terbuka lagi saat halaman dimuat ulang.
    router.replace(pathname, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user, requestedRtp, requestedNew])

  const filteredRtps = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allScopedRtps.filter((row) => {
      if (statusFilter === INCOMPLETE ? row.complete : statusFilter !== 'all' && row.effectiveStatus !== statusFilter) return false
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
        if (twFilter !== 'all' && entryTriwulan(row.entry) !== twFilter) return false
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
  }, [allScopedRtps, monitoring, query, twFilter])

  if (!ready || !user) return null

  const activeIncidentCount = allScopedIncidents.filter(
    (i) => !i.isNihil && (twFilter === 'all' || i.triwulan === twFilter),
  ).length
  const scopedTwRtps = allScopedRtps
  const rtpCounts = Object.fromEntries(RTP_STATUS_LIST.map((st) => [st, scopedTwRtps.filter((r) => r.effectiveStatus === st).length])) as Record<RtpStatus, number>

  const incompleteRows = scopedTwRtps.filter((r) => !r.complete)
  const showRtps = (status: string) => {
    setTab('mitigasi')
    setStatusFilter(status)
  }

  // NIHIL dicatat per triwulan; saat semua triwulan tampil, yang dipakai triwulan berjalan.
  const nihilTriwulan: Triwulan | null =
    twFilter !== 'all' ? twFilter : year === Number(today().slice(0, 4)) ? inferTriwulanFromDate(today()) : null
  const recordedRiskIds = new Set(allScopedIncidents.filter((i) => i.triwulan === nihilTriwulan).map((i) => i.riskId))
  const unrecordedCount = !nihilTriwulan ? 0 : unitRisks.filter((r) => !recordedRiskIds.has(r.id)).length
  const canMarkNihil = !!nihilTriwulan && canEditTw(nihilTriwulan) && unrecordedCount > 0 && triwulanStarted(year, nihilTriwulan)
  const nihilCount = allScopedIncidents.filter((i) => i.isNihil && (twFilter === 'all' || i.triwulan === twFilter)).length
  const closedTws = TRIWULAN_LIST.filter(twClosed)
  const openTws = TRIWULAN_LIST.filter((tw) => !twClosed(tw))
  const showIncidents = (filter: typeof nihilFilter) => setNihilFilter(filter)

  const submitNihil = async () => {
    if (!nihilTriwulan) return
    try {
      const count = await markNihil(year, nihilTriwulan)
      toast.success(`${count} risiko ditandai NIHIL untuk Triwulan ${nihilTriwulan}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menandai NIHIL')
    } finally {
      setConfirmNihil(false)
    }
  }

  const confirmDeleteEntry = async () => {
    if (!deleteEntry) return
    try {
      await deleteMonitoring(deleteEntry.id)
      // Form yang sedang mengubah catatan ini tidak berlaku lagi.
      setActiveDialog((prev) => (prev?.entryId === deleteEntry.id ? null : prev))
      toast.success('Catatan monitoring dihapus')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan')
    } finally {
      setDeleteEntry(null)
    }
  }

  const openIncidentDialog = (existing?: RiskIncident) => {
    setIncError('')
    if (existing) {
      setIncDialog({
        id: existing.id,
        riskId: existing.riskId,
        isNihil: existing.isNihil,
        incidentDate: existing.incidentDate || today(),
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
    setIncDialog({
      riskId: '', // dipilih sendiri supaya kejadian tidak tercatat di risiko yang keliru
      isNihil: false,
      incidentDate: today(),
      triwulan: inferTriwulanFromDate(today()),
      incidentName: '',
      location: '',
      probabilityScore: 3,
      probabilityNote: '',
      impactScore: 3,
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
    const original = incDialog.id ? incidents.find((i) => i.id === incDialog.id) : undefined
    const closedTw = [incDialog.triwulan, original?.triwulan].find((tw): tw is Triwulan => !!tw && twClosed(tw))
    if (closedTw) {
      setIncError(`Triwulan ${closedTw} ${year} sudah ditutup, sehingga kejadiannya tidak dapat dicatat atau diubah lagi.`)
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

  const editMonitoringEntry = (entry: MonitoringEntry) => {
    const row = allScopedRtps.find((r) => r.rtp.id === entry.rtpId)
    if (!row) return
    setMonError('')
    setActiveDialog({
      entryId: entry.id,
      rtp: row.rtp,
      risk: row.risk,
      reportDate: entry.reportDate,
      actualDate: entry.actualDate,
      status: entry.status,
      effectiveness: entry.effectiveness,
      actualResult: entry.actualResult,
      obstacles: entry.obstacles || '-',
      attachmentIds: entry.attachmentIds,
    })
  }

  const openMonitoringDialog = (row: RtpRow) => {
    setMonError('')
    // Nilai terakhir diteruskan dari catatan terbaru, termasuk dari triwulan sebelumnya.
    const last = row.entries[0]
    const prevEff = last?.effectiveness
    setActiveDialog({
      rtp: row.rtp,
      risk: row.risk,
      reportDate: defaultReportDate,
      actualDate: last?.actualDate || (row.rtp.status === 'Selesai' ? today() : ''),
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
      toast.error('Bukti harus berupa foto (JPG atau PNG).')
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
    if (activeDialog.reportDate.slice(0, 4) !== String(year)) {
      setMonError(`Tanggal laporan harus berada dalam periode ${year}.`)
      return
    }
    const reportTw = inferTriwulanFromDate(activeDialog.reportDate)
    const originalEntry = activeDialog.entryId ? monitoring.find((m) => m.id === activeDialog.entryId) : undefined
    const closedTw = [reportTw, originalEntry && entryTriwulan(originalEntry)].find((tw): tw is Triwulan => !!tw && twClosed(tw))
    if (closedTw) {
      setMonError(`Triwulan ${closedTw} ${year} sudah ditutup, sehingga progresnya tidak dapat dicatat atau diubah lagi.`)
      return
    }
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
      const entry: MonitoringEntry = {
        id: activeDialog.entryId ?? uid('mon'),
        rtpId: activeDialog.rtp.id,
        reportDate: activeDialog.reportDate,
        actualDate: activeDialog.actualDate,
        actualResult: activeDialog.actualResult.trim(),
        status: activeDialog.status,
        obstacles: activeDialog.obstacles.trim() || '-',
        effectiveness: activeDialog.effectiveness,
        attachmentIds: activeDialog.attachmentIds,
        by: user.name,
      }
      if (activeDialog.entryId) await updateMonitoring(entry)
      else await addMonitoring(entry)
      toast.success(activeDialog.entryId ? 'Catatan monitoring diperbarui' : 'Catatan monitoring pengendalian disimpan')
      setActiveDialog(null)
    } catch (err) {
      setMonError(err instanceof Error ? err.message : 'Gagal menyimpan catatan monitoring')
    } finally {
      setSavingMon(false)
    }
  }

  const exportExcel = () =>
    exportMonitoringExcel({ mode, orgName, user, twFilter, year, allScopedRtps, logExport })

  const exportPdf = () => {
    logExport(`${isIncidents ? 'Keterjadian Risiko' : 'Pengendalian Risiko'} ${year} (${twFilter === 'all' ? 'TW I-IV' : `TW ${twFilter}`}) [PDF]`)
    window.print()
  }

  const rtpColumns: Column<RtpRow>[] = [
    {
      key: 'risk',
      header: 'Pernyataan Risiko',
      cell: (row) => (
        <div className="flex max-w-sm flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-pale px-1.5 py-0.5 tabular-nums text-[11px] font-semibold text-brand">
              {row.risk.number}
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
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
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Uraian dari Evaluasi Risiko
          </span>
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
      header: 'Jadwal',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatRtpMonths(row.rtp.target, row.rtp.startDate, row.rtp.endDate)}</span>
      ),
    },
    {
      key: 'completeness',
      header: twFilter === 'all' ? 'Kelengkapan' : `Kelengkapan TW ${twFilter}`,
      cell: (row) =>
        row.rtp.status === 'Dibatalkan' ? (
          <span className="text-xs text-muted-foreground">Dibatalkan</span>
        ) : !row.started && !row.hasNote ? (
          <span className="text-xs text-muted-foreground">Jadwal belum mulai</span>
        ) : (
          <div className="flex flex-col gap-1">
            <CompletenessMark ok={row.hasNote} label="Catatan" />
            <CompletenessMark ok={row.hasPhoto} label="Foto" />
          </div>
        ),
    },
    {
      key: 'effectiveness',
      header: 'Efektivitas',
      cell: (row) => (
        <span className={row.latestMonitoring ? 'text-xs font-medium text-foreground' : 'text-xs text-muted-foreground'}>
          {row.latestMonitoring?.effectiveness ?? 'Belum dinilai'}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      className: 'text-right',
      cell: (row) => {
        const editable = canRecordProgress && row.rtp.status !== 'Dibatalkan'
        return (
          <Button
            size="sm"
            variant={editable ? 'default' : 'outline'}
            className={editable ? 'bg-brand-gradient' : undefined}
            onClick={() => openMonitoringDialog(row)}
          >
            {editable ? 'Catat Progres' : canEdit ? <><Lock aria-hidden /> Lihat Riwayat</> : 'Lihat Riwayat'}
          </Button>
        )
      },
    },
  ]

  // Foto bukti per triwulan: hanya foto triwulan catatan ini (dari tanggal pelaporannya) yang ditampilkan,
  // ditambah foto yang sudah ditautkan ke catatan yang sedang diubah.
  const photoPeriod = (att: Attachment): { year: number; tw: Triwulan } => {
    const linked = monitoring.find((m) => m.attachmentIds.includes(att.id))
    if (linked) return { year: Number(linked.reportDate.slice(0, 4)), tw: entryTriwulan(linked) }
    const uploaded = new Date(att.uploadedAt)
    return Number.isNaN(uploaded.getTime())
      ? { year, tw: 'I' }
      : { year: uploaded.getFullYear(), tw: triwulanOfMonth(uploaded.getMonth() + 1) }
  }
  const dialogTw = activeDialog ? inferTriwulanFromDate(activeDialog.reportDate) : null
  const dialogAttachments = activeDialog
    ? attachments.filter((a) => {
        if (a.riskId !== activeDialog.risk.id || (a.rtpId && a.rtpId !== activeDialog.rtp.id)) return false
        if (activeDialog.attachmentIds.includes(a.id)) return true
        const period = photoPeriod(a)
        return period.year === Number(activeDialog.reportDate.slice(0, 4)) && period.tw === dialogTw
      })
    : []
  const dialogHistory = activeDialog
    ? monitoring
        .filter((m) => m.rtpId === activeDialog.rtp.id)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
    : []

  const printTriwulans = twFilter === 'all' ? TRIWULAN_LIST : [twFilter]
  const editingEntry = activeDialog?.entryId ? monitoring.find((m) => m.id === activeDialog.entryId) : undefined
  const dialogEditable = !!activeDialog && (editingEntry ? canEditTw(entryTriwulan(editingEntry)) : canRecordProgress)

  return (
    <div className="flex flex-col gap-6">
      {/* Screen UI */}
      <div className="no-print flex flex-col gap-6">
        <PageHeader
          title={
            isIncidents
              ? mode === 'company' ? 'Keterjadian Risiko Perusahaan' : 'Keterjadian Risiko'
              : mode === 'company' ? 'Pengendalian Risiko Perusahaan' : 'Pengendalian Risiko'
          }
          description={
            isIncidents
              ? 'Pencatatan keterjadian risiko berdasarkan tanggal kejadian, atau tanda NIHIL bila tidak ada kejadian, per Triwulan (I–IV).'
              : 'Pemantauan progres mitigasi / Rencana Tindak Pengendalian (RTP) beserta bukti pelaksanaannya per Triwulan (I–IV).'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!isIncidents && (
                <Button variant="outline" onClick={exportExcel}>
                  <FileSpreadsheet /> Unduh Excel
                </Button>
              )}
              <Button variant="outline" onClick={exportPdf}>
                <Printer /> Unduh PDF
              </Button>
              {isIncidents && canEdit && openTws.length > 0 && (
                <Button className="bg-brand-gradient" onClick={() => openIncidentDialog()}>
                  <Plus /> Catat Kejadian
                </Button>
              )}
            </div>
          }
        />

        {mode === 'company' && <ReadOnlyNote />}

        {mode === 'unit' && locked && !isYearNotOpened(periods, year) && (
          <p className="flex items-center gap-2 rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
            <Lock className="size-4 shrink-0" aria-hidden />
            {`${isIncidents ? 'Keterjadian risiko' : 'Pengendalian risiko'} periode ${year} hanya dapat dibaca karena laporan sedang diperiksa, laporan dikunci, atau periode sudah ditutup.`}
          </p>
        )}

        {!isIncidents && canEdit && twFilter !== 'all' && twState(twFilter) === 'belum' && (
          <p className="flex items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            <CalendarDays className="size-4 shrink-0" aria-hidden />
            Triwulan {twFilter} {year} belum dimulai. Daftar mitigasinya sama sepanjang tahun; progresnya dapat dicatat saat Triwulan {twFilter} berjalan.
          </p>
        )}

        {canEdit && (
          <UnlockRequestNotice
            closedTws={closedTws}
            openTws={openTws}
            selectedTw={twFilter === 'all' ? null : twFilter}
            subject={isIncidents ? 'kejadiannya' : 'progresnya'}
          />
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
            ).map((opt) => {
              const state = opt.value === 'all' ? null : twState(opt.value)
              const closed = state === 'berakhir' || state === 'admin'
              return (
                <Button
                  key={opt.value}
                  size="sm"
                  variant={twFilter === opt.value ? 'default' : 'ghost'}
                  className={twFilter === opt.value ? 'bg-brand-gradient' : ''}
                  title={state ? TRIWULAN_STATE_TEXT[state] : undefined}
                  onClick={() => setTwFilter(opt.value)}
                >
                  {closed && <Lock aria-label={TRIWULAN_STATE_TEXT[state]} />}
                  {opt.label}
                </Button>
              )
            })}
          </div>
          <span className="text-xs text-muted-foreground">
            Periode Tahun <strong className="text-foreground">{year}</strong>
          </span>
        </div>

        {/* Summary Cards */}
        {isIncidents ? (
          <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-4">
            <CardFilter label="Lihat semua catatan" active={nihilFilter === 'all'} onClick={() => showIncidents('all')}>
              <StatCard tone="brand" label="Total Catatan" value={activeIncidentCount + nihilCount} icon={ListChecks} />
            </CardFilter>
            <CardFilter label="Lihat kejadian tercatat" active={nihilFilter === 'terjadi'} onClick={() => showIncidents('terjadi')}>
              <StatCard tone="t" label="Kejadian Tercatat" value={activeIncidentCount} icon={History} />
            </CardFilter>
            <CardFilter label="Lihat tanda NIHIL" active={nihilFilter === 'nihil'} onClick={() => showIncidents('nihil')}>
              <StatCard tone="r" label="NIHIL" value={nihilCount} icon={CheckCircle2} hint="Tidak ada kejadian" />
            </CardFilter>
            <StatCard
              label="Risiko Belum Dicatat"
              value={nihilTriwulan ? unrecordedCount : '-'}
              icon={ListTodo}
              hint={nihilTriwulan ? `Triwulan ${nihilTriwulan}` : 'Pilih triwulan'}
            />
          </div>
        ) : (
        <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <CardFilter label="Lihat semua mitigasi" active={tab === 'mitigasi' && statusFilter === 'all'} onClick={() => showRtps('all')}>
            <StatCard tone="brand" label="Total Mitigasi (RTP)" value={scopedTwRtps.length} icon={ShieldCheck} hint={rtpCounts.Dibatalkan > 0 ? `Termasuk ${rtpCounts.Dibatalkan} dibatalkan` : undefined} />
          </CardFilter>
          <CardFilter label="Lihat RTP yang belum lengkap" active={tab === 'mitigasi' && statusFilter === INCOMPLETE} onClick={() => showRtps(INCOMPLETE)}>
            <StatCard label="Belum Lengkap" value={incompleteRows.length} icon={ListTodo} />
          </CardFilter>
          <CardFilter label="Lihat RTP belum dimulai" active={tab === 'mitigasi' && statusFilter === 'Belum Dimulai'} onClick={() => showRtps('Belum Dimulai')}>
            <StatCard label="RTP Belum Dimulai" value={rtpCounts['Belum Dimulai']} icon={CircleDashed} />
          </CardFilter>
          <CardFilter label="Lihat RTP berjalan" active={tab === 'mitigasi' && statusFilter === 'Berjalan'} onClick={() => showRtps('Berjalan')}>
            <StatCard label="RTP Berjalan" value={rtpCounts.Berjalan} icon={Activity} />
          </CardFilter>
          <CardFilter label="Lihat RTP selesai" active={tab === 'mitigasi' && statusFilter === 'Selesai'} onClick={() => showRtps('Selesai')}>
            <StatCard tone="r" label="RTP Selesai" value={rtpCounts.Selesai} icon={CheckCircle2} />
          </CardFilter>
          <CardFilter label="Lihat RTP terlambat" active={tab === 'mitigasi' && statusFilter === 'Terlambat'} onClick={() => showRtps('Terlambat')}>
            <StatCard tone="st" label="RTP Terlambat" value={rtpCounts.Terlambat} icon={AlertTriangle} />
          </CardFilter>
        </div>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="gap-4">
          {!isIncidents && (
            <div className="no-scrollbar overflow-x-auto">
              <TabsList>
                <TabsTrigger value="mitigasi">
                  Mitigasi Risiko / RTP ({filteredRtps.length})
                </TabsTrigger>
                <TabsTrigger value="history">
                  Riwayat Progres ({historyRows.length})
                </TabsTrigger>
              </TabsList>
            </div>
          )}

          {/* Filter Row */}
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isIncidents ? 'Cari kejadian, pernyataan risiko, lokasi, atau pemicu...' : 'Cari pernyataan risiko, mitigasi, penanggung jawab, atau progres...'}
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
                options={[{ value: 'all', label: 'Semua Status RTP' }, { value: INCOMPLETE, label: 'Belum lengkap' }, ...RTP_STATUS_LIST]}
                className="w-full lg:w-48"
              />
            )}
          </div>

          {/* Tab 1: Keterjadian Risiko */}
          <TabsContent value="incidents" className="m-0 flex flex-col gap-3">
            {canMarkNihil && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-3 text-xs">
                <span className="text-muted-foreground">
                  <strong className="tabular-nums text-foreground">{unrecordedCount} risiko</strong> belum punya catatan pada Triwulan {nihilTriwulan}. Tidak ada kejadian?
                </span>
                <Button size="sm" variant="action" onClick={() => setConfirmNihil(true)}>
                  <Check /> Tandai NIHIL
                </Button>
              </div>
            )}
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
                  {canEdit && openTws.length > 0 && (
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
                  if (inc.isNihil) {
                    return (
                      <div key={inc.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-2.5 text-xs">
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">NIHIL · TW {inc.triwulan}</span>
                          {risk && <span className="font-semibold tabular-nums text-brand">{risk.number}</span>}
                          <span className="text-foreground">{risk?.event ?? '-'}</span>
                          {mode === 'company' && <span className="text-muted-foreground">{orgName(inc.orgId)}</span>}
                        </span>
                        {canEditTw(inc.triwulan) && (
                          <Button variant="ghost" size="icon-sm" aria-label={`Hapus tanda NIHIL ${risk?.number ?? ''}`} onClick={() => setDeleteTarget(inc)}>
                            <X />
                          </Button>
                        )}
                      </div>
                    )
                  }
                  const mitigations = rtps.filter((t) => t.riskId === inc.riskId && t.status !== 'Dibatalkan')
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
                            {formatDate(inc.incidentDate)}
                          </span>
                          {risk && (
                            <span className="rounded bg-pale px-2 py-0.5 tabular-nums text-[11px] font-semibold text-brand">
                              {risk.number}
                            </span>
                          )}
                          <span className="text-xs font-medium text-muted-foreground">{orgName(inc.orgId)}</span>
                        </div>
                        {canEditTw(inc.triwulan) && (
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
                            {inc.incidentName}
                          </h3>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            <strong className="text-foreground/80">Pernyataan Risiko:</strong> {risk?.event ?? '-'}
                          </p>
                          {inc.trigger && inc.trigger !== '-' && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              <strong className="text-foreground/80">Pemicu Kejadian:</strong> {inc.trigger}
                            </p>
                          )}
                          {mitigations.length > 0 && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              <strong className="text-foreground/80">Uraian Pengendalian (Evaluasi):</strong>{' '}
                              {mitigations.map((t) => t.description).join('; ')}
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
                              <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">
                                Skor Kemungkinan
                              </span>
                              <span className="font-semibold text-foreground">
                                {inc.probabilityScore} ({PROBABILITY_LABELS[inc.probabilityScore] ?? ''})
                              </span>
                              {inc.probabilityNote && (
                                <span className="block text-[11px] text-muted-foreground">{inc.probabilityNote}</span>
                              )}
                            </div>
                            <div>
                              <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">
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
              emptyTitle={
                statusFilter === 'all'
                  ? 'Belum ada rencana mitigasi (RTP) pada periode ini.'
                  : statusFilter === INCOMPLETE
                    ? `Semua RTP yang jadwalnya sudah mulai punya catatan dan foto ${twFilter === 'all' ? 'pada periode ini' : `pada Triwulan ${twFilter}`}.`
                    : `Tidak ada RTP berstatus ${statusFilter} pada periode ini.`
              }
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
                        {risk && <span className="tabular-nums font-semibold text-brand">{risk.number}</span>}
                        <span className="font-medium text-foreground">{risk?.event ?? '-'}</span>
                      </div>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        {formatDate(entry.reportDate)} · {entry.by}
                        {canEditTw(entryTriwulan(entry)) && (
                          <>
                            <Button variant="ghost" size="icon-sm" aria-label="Ubah catatan" onClick={() => editMonitoringEntry(entry)}><Pencil /></Button>
                            <Button variant="ghost" size="icon-sm" aria-label="Hapus catatan" onClick={() => setDeleteEntry(entry)}><Trash2 /></Button>
                          </>
                        )}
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
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => (isPhoto(att) ? setPreviewAtt(att) : downloadAttachment(att))}
                              className="inline-flex items-center gap-1 rounded bg-accent px-2 py-0.5 text-[11px] font-medium text-brand hover:underline"
                            >
                              <Paperclip className="size-3" /> {att.name}
                            </button>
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
      <MonitoringPrint
        section={section}
        printTriwulans={printTriwulans}
        allScopedIncidents={allScopedIncidents}
        allScopedRtps={allScopedRtps}
        mode={mode}
        orgName={orgName}
        user={user}
        year={year}
        risks={risks}
      />

      {/* Dialog: Catat / Ubah Keterjadian Risiko */}
      <IncidentDialog
        incDialog={incDialog}
        setIncDialog={setIncDialog}
        handleSelectIncidentRisk={handleSelectIncidentRisk}
        unitRisks={unitRisks}
        incError={incError}
        savingInc={savingInc}
        submitIncident={submitIncident}
        isTriwulanClosed={twClosed}
      />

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

      <ConfirmDialog
        open={confirmNihil}
        onOpenChange={setConfirmNihil}
        title={`Tandai NIHIL Triwulan ${nihilTriwulan}?`}
        description={`${unrecordedCount} risiko yang belum punya catatan akan ditandai tidak ada kejadian. Bila nanti terjadi, catat kejadiannya seperti biasa; tanda NIHIL risiko itu otomatis diganti.`}
        confirmLabel="Ya, Tandai NIHIL"
        onConfirm={submitNihil}
      />

      <AttachmentPreviewDialog attachment={previewAtt} onClose={() => setPreviewAtt(null)} />

      {/* Dialog: Pemantauan Mitigasi / RTP */}
      <ProgressDialog
        activeDialog={activeDialog}
        setActiveDialog={setActiveDialog}
        canEdit={dialogEditable}
        uploadingFile={uploadingFile}
        handleUploadInDialog={handleUploadInDialog}
        dialogAttachments={dialogAttachments}
        monError={monError}
        dialogHistory={dialogHistory}
        savingMon={savingMon}
        submitMonitoring={submitMonitoring}
        onEditEntry={editMonitoringEntry}
        onDeleteEntry={setDeleteEntry}
        entryAccess={(m) => (!canEdit ? 'readonly' : twClosed(entryTriwulan(m)) ? 'locked' : 'editable')}
        dialogTriwulan={dialogTw}
      />

      <ConfirmDialog
        open={!!deleteEntry}
        onOpenChange={(o) => !o && setDeleteEntry(null)}
        title="Hapus catatan monitoring?"
        description={deleteEntry ? `Catatan tanggal ${formatDate(deleteEntry.reportDate)} akan dihapus. Status RTP mengikuti catatan terbaru yang tersisa.` : ''}
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={confirmDeleteEntry}
      />
    </div>
  )
}
